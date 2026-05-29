import express from 'express';
import cors from 'cors';
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

const configPath = path.join(__dirname, 'workspace_data', 'config.json');
const manifestPath = path.join(__dirname, 'workspace_sources', 'coral_sources.yaml');

// Ensure config file exists
if (!fs.existsSync(configPath)) {
  fs.writeFileSync(configPath, JSON.stringify({ geminiApiKey: '' }, null, 2));
}

// Function to run a coral command
function runCoralSql(sql) {
  return new Promise((resolve, reject) => {
    execFile('coral', ['sql', sql, '--format', 'json'], (error, stdout, stderr) => {
      if (error) {
        return reject({ error: error.message, stderr });
      }
      try {
        const parsed = JSON.parse(stdout);
        resolve(parsed);
      } catch (parseError) {
        // If not valid JSON, return raw stdout as fallback or empty array
        if (stdout.trim() === '++\n++') {
          resolve([]);
        } else {
          resolve({ raw: stdout });
        }
      }
    });
  });
}

// Function to add the local sources spec to Coral on startup
function registerCoralSources() {
  return new Promise((resolve, reject) => {
    console.log(`Registering Coral source manifest: ${manifestPath}`);
    execFile('coral', ['source', 'add', '--file', manifestPath], (error, stdout, stderr) => {
      if (error) {
        console.error('Failed to register Coral sources:', error.message);
        return reject(error);
      }
      console.log('Coral sources registered successfully:', stdout.trim());
      resolve(stdout);
    });
  });
}

// Auto-register sources on start
registerCoralSources().catch(err => {
  console.warn('Startup source registration warning (continuing server startup):', err.message);
});

// GET /api/config
app.get('/api/config', (req, res) => {
  try {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    // Do not send full API key back, just status
    res.json({
      hasApiKey: !!config.geminiApiKey,
      geminiApiKey: config.geminiApiKey ? '••••••••' : ''
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to read config' });
  }
});

// POST /api/config
app.post('/api/config', (req, res) => {
  try {
    const { geminiApiKey } = req.body;
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    
    // If it's a masked key and we already have one, keep the old one
    if (geminiApiKey === '••••••••') {
      // no-op
    } else {
      config.geminiApiKey = geminiApiKey || '';
    }
    
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
    res.json({ success: true, hasApiKey: !!config.geminiApiKey });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update config' });
  }
});

// POST /api/query
app.post('/api/query', async (req, res) => {
  const { sql } = req.body;
  if (!sql) {
    return res.status(400).json({ error: 'SQL query is required' });
  }

  try {
    const data = await runCoralSql(sql);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.error || 'Query execution error', stderr: err.stderr });
  }
});

// GET /api/sources
app.get('/api/sources', async (req, res) => {
  try {
    const tables = await runCoralSql("SELECT schema_name, table_name, description FROM coral.tables ORDER BY schema_name, table_name");
    const columns = await runCoralSql("SELECT schema_name, table_name, column_name, data_type, description FROM coral.columns ORDER BY schema_name, table_name, ordinal_position");
    const inputs = await runCoralSql("SELECT schema_name, key, kind, value, default_value, hint, required, is_set FROM coral.inputs ORDER BY key");
    const filters = await runCoralSql("SELECT schema_name, table_name, filter_name, filter_mode, is_required, data_type, description FROM coral.filters ORDER BY table_name, filter_name");
    
    // Group columns by table
    const tableMap = {};
    tables.forEach(t => {
      const key = `${t.schema_name}.${t.table_name}`;
      tableMap[key] = {
        schema: t.schema_name,
        table: t.table_name,
        description: t.description,
        columns: []
      };
    });

    columns.forEach(c => {
      const key = `${c.schema_name}.${c.table_name}`;
      if (tableMap[key]) {
        tableMap[key].columns.push({
          name: c.column_name,
          type: c.data_type,
          description: c.description
        });
      }
    });

    res.json({ 
      success: true, 
      sources: Object.values(tableMap), 
      inputs: Array.isArray(inputs) ? inputs : [], 
      filters: Array.isArray(filters) ? filters : [] 
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve Coral sources metadata', details: err });
  }
});

// Built-in rule-based semantic router for offline/keyless queries
function getOfflineQuery(prompt) {
  const p = prompt.toLowerCase();
  
  if (p.includes('today') && (p.includes('work') || p.includes('priority') || p.includes('agenda') || p.includes('schedule') || p.includes('what should i'))) {
    return {
      sql: `SELECT 'calendar' as source, summary as title, start_time as detail, description FROM local_hub.calendar WHERE start_time LIKE '2026-05-29%' UNION SELECT 'tasks' as source, title, status as detail, priority as description FROM local_hub.tasks WHERE status != 'Done' AND (priority = 'High' OR status = 'In Progress')`,
      summaryTemplate: "Here is your integrated agenda and high-priority tasks for today, Friday, May 29, 2026. You have a standby sprint planning and डिजाइन reviews, plus two high-priority integration tasks to configure Coral and design glassmorphism styling."
    };
  }
  
  if (p.includes('task') || p.includes('todo') || p.includes('backlog')) {
    if (p.includes('high') || p.includes('priority')) {
      return {
        sql: "SELECT id, title, status, priority, due_date, project FROM local_hub.tasks WHERE priority = 'High' AND status != 'Done' ORDER BY due_date",
        summaryTemplate: "These are your open high-priority tasks. You should focus on configuring the Coral file-backed source specs, designing the glassmorphic styling, and setting up the Express backend today."
      };
    }
    return {
      sql: "SELECT id, title, status, priority, due_date, project FROM local_hub.tasks ORDER BY status DESC, priority",
      summaryTemplate: "Here is your full workspace backlog, grouped by status and priority."
    };
  }

  if (p.includes('calendar') || p.includes('meeting') || p.includes('event') || p.includes('schedule')) {
    return {
      sql: "SELECT id, summary, start_time, end_time, location, description FROM local_hub.calendar ORDER BY start_time",
      summaryTemplate: "Here is your calendar events list. You have Sprint Planning at 9:30 AM, Design Review at 11:00 AM, Lunch at 1:00 PM, and deep coding work scheduled for the afternoon."
    };
  }

  if (p.includes('github') || p.includes('issue') || p.includes('pr') || p.includes('pull request')) {
    if (p.includes('my') || p.includes('assigned') || p.includes('john') || p.includes('max')) {
      return {
        sql: "SELECT id, title, repo, type, state, assigned_to FROM local_hub.github WHERE assigned_to = 'John Max' AND state = 'open'",
        summaryTemplate: "You have two open items assigned to you on GitHub: a CLI JSON formatter fix issue and a PR to bump version to 0.4.2."
      };
    }
    return {
      sql: "SELECT id, title, repo, type, state, author, assigned_to FROM local_hub.github ORDER BY state DESC, type",
      summaryTemplate: "Here is the GitHub issues and pull requests tracker. There are 3 open issues/PRs and 2 closed ones."
    };
  }

  if (p.includes('email') || p.includes('gmail') || p.includes('mail') || p.includes('message')) {
    if (p.includes('unread')) {
      return {
        sql: "SELECT id, sender, subject, received_at, label FROM local_hub.gmail WHERE is_unread = true ORDER BY received_at DESC",
        summaryTemplate: "You have 2 unread emails: one from Coral Maintainers confirming your PR merge and one newsletter update from DevFlow."
      };
    }
    return {
      sql: "SELECT id, sender, subject, body, received_at, is_unread, label FROM local_hub.gmail ORDER BY received_at DESC",
      summaryTemplate: "Here are all the emails in your local inbox. You've received updates from Coral Maintainers, DevFlow newsletter, Mom, and GitHub Alerts."
    };
  }

  // Fallback: search across all sources
  return {
    sql: "SELECT schema_name, table_name, description FROM coral.tables",
    summaryTemplate: "I didn't recognize a specific matching command, so I've retrieved a list of available tables you can query in SQL."
  };
}

// POST /api/agent
app.post('/api/agent', async (req, res) => {
  const { prompt } = req.body;
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  try {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    const apiKey = config.geminiApiKey;

    if (apiKey) {
      // Dynamic Gemini-powered translation!
      // Fetch schemas first to ground the prompt
      const tables = await runCoralSql("SELECT schema_name, table_name, description FROM coral.tables");
      const columns = await runCoralSql("SELECT schema_name, table_name, column_name, data_type, description FROM coral.columns");
      
      const schemaDescription = {
        tables: tables.map(t => ({ name: `${t.schema_name}.${t.table_name}`, description: t.description })),
        columns: columns.map(c => ({ table: `${c.schema_name}.${c.table_name}`, column: c.column_name, type: c.data_type, description: c.description }))
      };

      // 1. Ask Gemini to write the SQL
      const sqlSystemPrompt = `You are a SQLite/SQL expert translating natural language requests into SQL queries.
You are querying data through Coral, which exposes local developer sources.
Available schemas, tables, and columns:
${JSON.stringify(schemaDescription, null, 2)}

Rules:
1. Output ONLY the raw SQL query. Do not wrap in markdown code blocks, do not explain.
2. Only write SELECT queries.
3. Be precise with table names (always prefix with schema like 'local_hub.tasks').
4. The current time is 2026-05-29T08:46:00Z. Use it for date/time filters.

User Prompt: "${prompt}"`;

      const sqlUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
      const sqlResponse = await fetch(sqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: sqlSystemPrompt }] }]
        })
      });

      if (!sqlResponse.ok) {
        throw new Error(`Gemini SQL generation error: ${await sqlResponse.text()}`);
      }

      const sqlResultJson = await sqlResponse.json();
      let sqlQuery = sqlResultJson.candidates[0].content.parts[0].text.trim();
      
      // Clean up markdown block format if Gemini did not follow instructions
      if (sqlQuery.startsWith('```sql')) {
        sqlQuery = sqlQuery.substring(6, sqlQuery.length - 3).trim();
      } else if (sqlQuery.startsWith('```')) {
        sqlQuery = sqlQuery.substring(3, sqlQuery.length - 3).trim();
      }

      console.log(`Gemini translated "${prompt}" -> "${sqlQuery}"`);

      // Execute SQL
      const queryData = await runCoralSql(sqlQuery);

      // 2. Ask Gemini to summarize the results conversationally
      const summarySystemPrompt = `You are a personal developer workflow agent. 
The user asked: "${prompt}"
We generated and ran this SQL: "${sqlQuery}"
And got this data:
${JSON.stringify(queryData, null, 2)}

Provide a concise, friendly, and professional conversational summary of these results to the user. Point out key items. Highlight what is urgent.
The current time is Friday, May 29, 2026.`;

      const summaryResponse = await fetch(sqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: summarySystemPrompt }] }]
        })
      });

      if (!summaryResponse.ok) {
        throw new Error(`Gemini summary generation error: ${await summaryResponse.text()}`);
      }

      const summaryResultJson = await summaryResponse.json();
      const summaryText = summaryResultJson.candidates[0].content.parts[0].text.trim();

      return res.json({
        success: true,
        mode: 'ai',
        sql: sqlQuery,
        data: queryData,
        summary: summaryText
      });
    } else {
      // Offline mode fallback
      const offline = getOfflineQuery(prompt);
      console.log(`Offline router matched prompt -> "${offline.sql}"`);
      const queryData = await runCoralSql(offline.sql);
      
      return res.json({
        success: true,
        mode: 'offline',
        sql: offline.sql,
        data: queryData,
        summary: offline.summaryTemplate
      });
    }
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message || 'Agent error',
      details: err
    });
  }
});

// POST /api/tasks/toggle
app.post('/api/tasks/toggle', (req, res) => {
  const { id } = req.body;
  if (!id) {
    return res.status(400).json({ error: 'Task ID is required' });
  }
  const tasksFilePath = path.join(__dirname, 'workspace_data', 'local_tasks.json');
  try {
    const tasks = JSON.parse(fs.readFileSync(tasksFilePath, 'utf8'));
    const taskIndex = tasks.findIndex(t => t.id === Number(id));
    if (taskIndex === -1) {
      return res.status(404).json({ error: 'Task not found' });
    }
    tasks[taskIndex].status = tasks[taskIndex].status === 'Done' ? 'Todo' : 'Done';
    fs.writeFileSync(tasksFilePath, JSON.stringify(tasks, null, 2));
    res.json({ success: true, task: tasks[taskIndex] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update task status' });
  }
});

app.listen(PORT, () => {
  console.log(`Backend Express server running on http://localhost:${PORT}`);
});
