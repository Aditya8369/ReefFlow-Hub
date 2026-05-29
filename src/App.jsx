import React, { useState, useEffect } from 'react';
import { 
  Database, 
  Terminal, 
  MessageSquare, 
  Settings, 
  Calendar, 
  CheckSquare, 
  Github, 
  Mail, 
  Play, 
  Send, 
  RefreshCw, 
  ChevronRight, 
  Info,
  Clock,
  User,
  Key,
  Shield,
  FileText
} from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [appLoading, setAppLoading] = useState(true);
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'dark');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // System states
  const [sources, setSources] = useState([]);
  const [inputs, setInputs] = useState([]);
  const [filters, setFilters] = useState([]);
  const [sourcesSubTab, setSourcesSubTab] = useState('schemas');
  const [systemStatus, setSystemStatus] = useState({ backend: 'checking', coral: 'checking' });
  const [config, setConfig] = useState({ hasApiKey: false, apiKeyInput: '' });

  // Dashboard Data
  const [dashboardData, setDashboardData] = useState({
    calendar: [],
    tasks: [],
    github: [],
    gmail: []
  });

  // SQL Console states
  const [sqlQuery, setSqlQuery] = useState('SELECT * FROM local_hub.tasks LIMIT 5');
  const [sqlResult, setSqlResult] = useState(null);
  const [sqlHistory, setSqlHistory] = useState([
    'SELECT * FROM local_hub.tasks LIMIT 5',
    'SELECT * FROM local_hub.calendar WHERE start_time LIKE \'2026-05-29%\'',
    'SELECT * FROM local_hub.github WHERE state = \'open\'',
    'SELECT sender, subject, label FROM local_hub.gmail WHERE is_unread = true'
  ]);
  const [queryTime, setQueryTime] = useState(null);

  // AI Agent Chat states
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    {
      id: 1,
      sender: 'agent',
      text: "Hello! I am your ReefFlow Productivity Agent. I can search across your Gmail, Google Calendar, Notion Tasks, and GitHub repositories using local Coral SQL. Try asking me: \n\n* 'What should I work on today?'\n* 'Show me my high priority tasks'\n* 'Do I have any unread emails?'\n* 'What GitHub issues are assigned to me?'",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);

  // Load configuration & schemas
  useEffect(() => {
    checkSystemStatus();
    loadConfig();
    fetchSources();
    fetchDashboardData();

    // Initialize theme body class
    const savedTheme = localStorage.getItem('theme') || 'dark';
    if (savedTheme === 'light') {
      document.body.classList.add('theme-light');
    } else {
      document.body.classList.remove('theme-light');
    }

    // Smooth splash loader intro timer
    const timer = setTimeout(() => {
      setAppLoading(false);
    }, 1800);
    return () => clearTimeout(timer);
  }, []);

  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    localStorage.setItem('theme', newTheme);
    if (newTheme === 'light') {
      document.body.classList.add('theme-light');
    } else {
      document.body.classList.remove('theme-light');
    }
  };

  const checkSystemStatus = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/config');
      if (res.ok) {
        setSystemStatus(prev => ({ ...prev, backend: 'connected' }));
        // Run a simple test query to verify Coral CLI connection
        const testRes = await fetch('http://localhost:5000/api/query', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sql: 'SELECT schema_name FROM coral.tables LIMIT 1' })
        });
        if (testRes.ok) {
          setSystemStatus(prev => ({ ...prev, coral: 'connected' }));
        } else {
          setSystemStatus(prev => ({ ...prev, coral: 'error' }));
        }
      } else {
        setSystemStatus(prev => ({ ...prev, backend: 'error', coral: 'error' }));
      }
    } catch (err) {
      setSystemStatus({ backend: 'disconnected', coral: 'disconnected' });
    }
  };

  const loadConfig = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/config');
      if (res.ok) {
        const data = await res.json();
        setConfig(prev => ({
          ...prev,
          hasApiKey: data.hasApiKey,
          apiKeyInput: data.hasApiKey ? '••••••••' : ''
        }));
      }
    } catch (err) {
      console.error('Failed to load config:', err);
    }
  };

  const saveConfig = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('http://localhost:5000/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ geminiApiKey: config.apiKeyInput })
      });
      if (res.ok) {
        const data = await res.json();
        setConfig(prev => ({
          ...prev,
          hasApiKey: data.hasApiKey,
          apiKeyInput: data.hasApiKey ? '••••••••' : ''
        }));
        alert('Configuration saved successfully!');
      } else {
        alert('Failed to save config.');
      }
    } catch (err) {
      alert('Network error saving configuration.');
    } finally {
      setLoading(false);
    }
  };

  const fetchSources = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/sources');
      if (res.ok) {
        const data = await res.json();
        setSources(data.sources || []);
        setInputs(data.inputs || []);
        setFilters(data.filters || []);
      }
    } catch (err) {
      console.error('Failed to fetch sources:', err);
    }
  };

  const toggleTaskStatus = async (taskId) => {
    try {
      const res = await fetch('http://localhost:5000/api/tasks/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: taskId })
      });
      if (res.ok) {
        fetchDashboardData();
      }
    } catch (err) {
      console.error('Failed to toggle task status:', err);
    }
  };

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      const calendar = await runSql("SELECT * FROM local_hub.calendar ORDER BY start_time");
      const tasks = await runSql("SELECT * FROM local_hub.tasks ORDER BY status DESC, priority");
      const github = await runSql("SELECT * FROM local_hub.github ORDER BY state DESC, type");
      const gmail = await runSql("SELECT * FROM local_hub.gmail ORDER BY received_at DESC");

      setDashboardData({
        calendar: Array.isArray(calendar) ? calendar : [],
        tasks: Array.isArray(tasks) ? tasks : [],
        github: Array.isArray(github) ? github : [],
        gmail: Array.isArray(gmail) ? gmail : []
      });
    } catch (err) {
      setError("Failed to load dashboard data. Ensure the Express backend is running and Coral sources are registered.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const runSql = async (sql) => {
    const res = await fetch('http://localhost:5000/api/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql })
    });
    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error || 'SQL Query execution failed');
    }
    const result = await res.json();
    return result.data;
  };

  const handleConsoleExecute = async (overrideQuery) => {
    const queryToRun = overrideQuery || sqlQuery;
    setLoading(true);
    setError(null);
    setSqlResult(null);
    const start = performance.now();
    try {
      const data = await runSql(queryToRun);
      setSqlResult(data);
      setQueryTime(((performance.now() - start)).toFixed(1));
      if (!sqlHistory.includes(queryToRun)) {
        setSqlHistory(prev => [queryToRun, ...prev.slice(0, 9)]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSendChatMessage = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    const userMessage = {
      id: Date.now(),
      sender: 'user',
      text: chatInput,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setChatMessages(prev => [...prev, userMessage]);
    const promptToSend = chatInput;
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await fetch('http://localhost:5000/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: promptToSend })
      });

      if (!res.ok) {
        throw new Error('Agent failed to process the request.');
      }

      const result = await res.json();
      
      const agentMessage = {
        id: Date.now() + 1,
        sender: 'agent',
        text: result.summary,
        sql: result.sql,
        data: result.data,
        mode: result.mode,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setChatMessages(prev => [...prev, agentMessage]);
    } catch (err) {
      setChatMessages(prev => [...prev, {
        id: Date.now() + 1,
        sender: 'agent',
        text: `Error: ${err.message || 'I encountered an issue connecting to the Coral backend.'}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }]);
    } finally {
      setChatLoading(false);
    }
  };

  // Helper for priority pill colors
  const getPriorityColor = (prio) => {
    switch (prio) {
      case 'High': return 'rgb(239, 68, 68)';
      case 'Medium': return 'rgb(245, 158, 11)';
      case 'Low': return 'rgb(59, 130, 246)';
      default: return 'gray';
    }
  };

  // Helper for status pill colors
  const getStatusColor = (status) => {
    switch (status) {
      case 'Todo': return 'rgba(59, 130, 246, 0.2)';
      case 'In Progress': return 'rgba(245, 158, 11, 0.2)';
      case 'Done': return 'rgba(34, 197, 94, 0.2)';
      default: return 'rgba(255,255,255,0.1)';
    }
  };

  return (
    <>
      {/* Intro Splash Loader */}
      <div className={`splash-loader-container ${!appLoading ? 'fade-out' : ''}`}>
        <div className="spinner-outer">
          <div className="spinner-inner"></div>
          <div className="spinner-center"></div>
        </div>
        <div className="splash-text">REEFFLOW WORKSPACE SYSTEM</div>
      </div>

      <div style={{ display: 'flex', minHeight: '100vh', background: 'hsl(var(--bg-base))' }}>
      
      {/* SIDEBAR NAVIGATION */}
      <aside style={{
        width: '260px',
        borderRight: '1px solid hsl(var(--border-glass))',
        background: 'hsl(var(--bg-surface) / 0.7)',
        backdropFilter: 'blur(10px)',
        padding: '24px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '24px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', paddingLeft: '8px' }}>
          <div style={{
            background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--accent-violet)))',
            width: '36px',
            height: '36px',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 15px hsl(var(--primary) / 0.4)'
          }}>
            <Database size={20} color="white" />
          </div>
          <div>
            <h2 style={{ fontSize: '1.1rem', fontFamily: 'var(--font-display)', fontWeight: 800, letterSpacing: '-0.02em', background: 'linear-gradient(to right, #fff, #b0b0b0)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              REEFFLOW HUB
            </h2>
            <span style={{ fontSize: '0.7rem', color: 'hsl(var(--text-muted))', fontWeight: 600 }}>v1.0.0 (Local First)</span>
          </div>
        </div>

        {/* System Status Indicators */}
        <div style={{
          background: 'hsl(var(--bg-base) / 0.5)',
          padding: '12px',
          borderRadius: '10px',
          border: '1px solid hsl(var(--border-glass))',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          fontSize: '0.75rem'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'hsl(var(--text-secondary))' }}>Backend Server</span>
            <span style={{ 
              fontWeight: 'bold', 
              color: systemStatus.backend === 'connected' ? 'hsl(var(--status-done))' : 'rgb(239, 68, 68)',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: systemStatus.backend === 'connected' ? 'hsl(var(--status-done))' : 'rgb(239, 68, 68)', display: 'inline-block' }}></span>
              {systemStatus.backend}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'hsl(var(--text-secondary))' }}>Coral SQL Driver</span>
            <span style={{ 
              fontWeight: 'bold', 
              color: systemStatus.coral === 'connected' ? 'hsl(var(--status-done))' : 'rgb(239, 68, 68)',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: systemStatus.coral === 'connected' ? 'hsl(var(--status-done))' : 'rgb(239, 68, 68)', display: 'inline-block' }}></span>
              {systemStatus.coral}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'hsl(var(--text-secondary))' }}>AI Copilot Mode</span>
            <span style={{ 
              fontWeight: 'bold', 
              color: config.hasApiKey ? 'hsl(var(--accent-violet))' : 'hsl(var(--text-muted))'
            }}>
              {config.hasApiKey ? 'Gemini AI' : 'Offline Engine'}
            </span>
          </div>
        </div>

        {/* NAV TABS */}
        <nav style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
          <button 
            onClick={() => setActiveTab('dashboard')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              width: '100%',
              padding: '12px 14px',
              borderRadius: '10px',
              background: activeTab === 'dashboard' ? 'hsl(var(--primary) / 0.1)' : 'transparent',
              color: activeTab === 'dashboard' ? 'hsl(var(--primary))' : 'hsl(var(--text-secondary))',
              border: 'none',
              cursor: 'pointer',
              fontWeight: activeTab === 'dashboard' ? 600 : 500,
              fontSize: '0.9rem',
              textAlign: 'left',
              transition: 'all 0.2s'
            }}>
            <Calendar size={18} />
            Workspace Hub
          </button>
          <button 
            onClick={() => setActiveTab('agent')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              width: '100%',
              padding: '12px 14px',
              borderRadius: '10px',
              background: activeTab === 'agent' ? 'hsl(var(--primary) / 0.1)' : 'transparent',
              color: activeTab === 'agent' ? 'hsl(var(--primary))' : 'hsl(var(--text-secondary))',
              border: 'none',
              cursor: 'pointer',
              fontWeight: activeTab === 'agent' ? 600 : 500,
              fontSize: '0.9rem',
              textAlign: 'left',
              transition: 'all 0.2s'
            }}>
            <MessageSquare size={18} />
            AI Workflow Agent
          </button>
          <button 
            onClick={() => setActiveTab('console')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              width: '100%',
              padding: '12px 14px',
              borderRadius: '10px',
              background: activeTab === 'console' ? 'hsl(var(--primary) / 0.1)' : 'transparent',
              color: activeTab === 'console' ? 'hsl(var(--primary))' : 'hsl(var(--text-secondary))',
              border: 'none',
              cursor: 'pointer',
              fontWeight: activeTab === 'console' ? 600 : 500,
              fontSize: '0.9rem',
              textAlign: 'left',
              transition: 'all 0.2s'
            }}>
            <Terminal size={18} />
            SQL Console
          </button>
          <button 
            onClick={() => setActiveTab('sources')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              width: '100%',
              padding: '12px 14px',
              borderRadius: '10px',
              background: activeTab === 'sources' ? 'hsl(var(--primary) / 0.1)' : 'transparent',
              color: activeTab === 'sources' ? 'hsl(var(--primary))' : 'hsl(var(--text-secondary))',
              border: 'none',
              cursor: 'pointer',
              fontWeight: activeTab === 'sources' ? 600 : 500,
              fontSize: '0.9rem',
              textAlign: 'left',
              transition: 'all 0.2s'
            }}>
            <Database size={18} />
            Source Manager
          </button>
          <button 
            onClick={() => setActiveTab('settings')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              width: '100%',
              padding: '12px 14px',
              borderRadius: '10px',
              background: activeTab === 'settings' ? 'hsl(var(--primary) / 0.1)' : 'transparent',
              color: activeTab === 'settings' ? 'hsl(var(--primary))' : 'hsl(var(--text-secondary))',
              border: 'none',
              cursor: 'pointer',
              fontWeight: activeTab === 'settings' ? 600 : 500,
              fontSize: '0.9rem',
              textAlign: 'left',
              transition: 'all 0.2s'
            }}>
            <Settings size={18} />
            Settings
          </button>
        </nav>

        <div style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))', paddingLeft: '8px' }}>
          <div>Local time: 08:46 AM</div>
          <div>Friday, May 29, 2026</div>
        </div>
      </aside>

      {/* MAIN VIEWPORT */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
        
        {/* Top Header */}
        <header style={{
          height: '70px',
          borderBottom: '1px solid hsl(var(--border-glass))',
          padding: '0 32px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'hsl(var(--bg-surface) / 0.4)',
          backdropFilter: 'blur(8px)',
          zIndex: 10
        }}>
          <div>
            <h1 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-display)' }}>
              {activeTab === 'dashboard' && 'Developer Workspace Dashboard'}
              {activeTab === 'agent' && 'AI Workflow Agent Copilot'}
              {activeTab === 'console' && 'Interactive Coral SQL Console'}
              {activeTab === 'sources' && 'Schema & Source Spec Inspector'}
              {activeTab === 'settings' && 'System Configuration Settings'}
            </h1>
            <p style={{ fontSize: '0.75rem', color: 'hsl(var(--text-secondary))' }}>
              {activeTab === 'dashboard' && 'Integrated overview of agenda, tasks, issues, and emails.'}
              {activeTab === 'agent' && 'Ask questions in natural language. Translated to SQL queries on Coral.'}
              {activeTab === 'console' && 'Write and execute direct SQL queries against registered data sources.'}
              {activeTab === 'sources' && 'Review tables, database columns, and variable requirements.'}
              {activeTab === 'settings' && 'Configure Gemini model endpoints and local environment variables.'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <button 
              onClick={toggleTheme}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '8px',
                border: '1px solid hsl(var(--border-glass))',
                background: 'hsl(var(--bg-glass))',
                color: 'hsl(var(--text-primary))',
                cursor: 'pointer',
                fontSize: '0.85rem',
                fontWeight: 500,
                transition: 'all 0.2s'
              }}>
              {theme === 'dark' ? (
                <>
                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
                  Light Mode
                </>
              ) : (
                <>
                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
                  Dark Mode
                </>
              )}
            </button>
            <button 
              onClick={() => {
                fetchDashboardData();
                fetchSources();
                checkSystemStatus();
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '8px',
                border: '1px solid hsl(var(--border-glass))',
                background: 'hsl(var(--bg-glass))',
                color: 'hsl(var(--text-primary))',
                cursor: 'pointer',
                fontSize: '0.85rem',
                fontWeight: 500,
                transition: 'all 0.2s'
              }}>
              <RefreshCw size={14} className={loading ? 'spin-anim' : ''} />
              Sync Engine
            </button>
          </div>
        </header>

        {/* VIEW PORT CONTENT */}
        <div style={{ flex: 1, padding: '32px', overflowY: 'auto', background: 'transparent', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          
          <div style={{ flex: 1 }}>
          
          {error && (
            <div className="glass-panel" style={{
              padding: '16px',
              marginBottom: '24px',
              borderLeft: '4px solid rgb(239, 68, 68)',
              display: 'flex',
              gap: '12px',
              alignItems: 'center',
              background: 'rgba(239, 68, 68, 0.05)'
            }}>
              <Info size={20} color="rgb(239, 68, 68)" />
              <div>
                <h4 style={{ color: 'rgb(239, 68, 68)', fontSize: '0.9rem' }}>System Error Detected</h4>
                <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))', marginTop: '4px' }}>{error}</p>
              </div>
            </div>
          )}

          {/* VIEW: DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="dashboard-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: '24px' }}>
              
              {/* WIDGET: CALENDAR AGENDA */}
              <div className="glass-panel" style={{ gridColumn: 'span 6', padding: '24px', minHeight: '380px', display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1rem', color: 'hsl(var(--text-primary))' }}>
                    <Calendar size={18} color="hsl(var(--primary))" />
                    Today's Calendar & Events
                  </h3>
                  <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))', fontWeight: 600 }}>local_hub.calendar</span>
                </div>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1, overflowY: 'auto' }}>
                  {dashboardData.calendar.length === 0 ? (
                    <div style={{ textAlign: 'center', color: 'hsl(var(--text-muted))', margin: 'auto', fontSize: '0.85rem' }}>No events scheduled for today.</div>
                  ) : (
                    dashboardData.calendar.map(event => {
                      const date = new Date(event.start_time);
                      const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                      return (
                        <div key={event.id} style={{
                          display: 'flex',
                          gap: '16px',
                          padding: '12px',
                          borderRadius: '10px',
                          background: 'hsl(var(--bg-surface) / 0.5)',
                          borderLeft: '3px solid hsl(var(--primary))'
                        }}>
                          <div style={{ minWidth: '65px', textAlign: 'center' }}>
                            <div style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'hsl(var(--primary))' }}>{timeStr}</div>
                            <div style={{ fontSize: '0.7rem', color: 'hsl(var(--text-muted))', marginTop: '2px' }}>May 29</div>
                          </div>
                          <div>
                            <h4 style={{ fontSize: '0.9rem', fontWeight: 600 }}>{event.summary}</h4>
                            <p style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Clock size={12} /> {event.location}
                            </p>
                            <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))', marginTop: '6px' }}>{event.description}</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* WIDGET: TASKS BOARD */}
              <div className="glass-panel" style={{ gridColumn: 'span 6', padding: '24px', minHeight: '380px', display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1rem', color: 'hsl(var(--text-primary))' }}>
                    <CheckSquare size={18} color="hsl(var(--primary))" />
                    Notion Tasks Backlog
                  </h3>
                  <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))', fontWeight: 600 }}>local_hub.tasks</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, overflowY: 'auto' }}>
                  {dashboardData.tasks.length === 0 ? (
                    <div style={{ textAlign: 'center', color: 'hsl(var(--text-muted))', margin: 'auto', fontSize: '0.85rem' }}>No pending tasks in workspace.</div>
                  ) : (
                    dashboardData.tasks.map(task => (
                      <div key={task.id} style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px',
                        borderRadius: '10px',
                        background: task.status === 'Done' ? 'hsl(var(--bg-glass) / 0.1)' : 'hsl(var(--bg-surface) / 0.5)',
                        border: '1px solid hsl(var(--border-glass))',
                        opacity: task.status === 'Done' ? 0.7 : 1,
                        transition: 'all 0.2s ease'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <input
                            type="checkbox"
                            checked={task.status === 'Done'}
                            onChange={() => toggleTaskStatus(task.id)}
                            style={{
                              width: '16px',
                              height: '16px',
                              borderRadius: '4px',
                              accentColor: 'hsl(var(--primary))',
                              cursor: 'pointer'
                            }}
                          />
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <span style={{ fontSize: '0.65rem', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                              {task.project}
                            </span>
                            <span style={{ 
                              fontSize: '0.85rem', 
                              fontWeight: 500, 
                              textDecoration: task.status === 'Done' ? 'line-through' : 'none', 
                              color: task.status === 'Done' ? 'hsl(var(--text-muted))' : 'hsl(var(--text-primary))',
                              cursor: 'pointer'
                            }} onClick={() => toggleTaskStatus(task.id)}>
                              {task.title}
                            </span>
                            <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))' }}>
                              Due: {task.due_date}
                            </span>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <span style={{
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            padding: '3px 8px',
                            borderRadius: '12px',
                            color: getPriorityColor(task.priority),
                            background: `${getPriorityColor(task.priority)}15`,
                            border: `1px solid ${getPriorityColor(task.priority)}30`
                          }}>{task.priority}</span>
                          
                          <span style={{
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            padding: '3px 8px',
                            borderRadius: '12px',
                            background: getStatusColor(task.status),
                            color: task.status === 'Done' ? 'hsl(var(--status-done))' : task.status === 'In Progress' ? 'hsl(var(--status-progress))' : 'hsl(var(--status-todo))',
                            cursor: 'pointer'
                          }} onClick={() => toggleTaskStatus(task.id)}>{task.status}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* WIDGET: GITHUB REPO tracker */}
              <div className="glass-panel" style={{ gridColumn: 'span 7', padding: '24px', display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1rem' }}>
                    <Github size={18} color="hsl(var(--accent-violet))" />
                    GitHub Issues & PRs Triage
                  </h3>
                  <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))', fontWeight: 600 }}>local_hub.github</span>
                </div>

                <div className="table-container">
                  <table className="custom-table">
                    <thead>
                      <tr>
                        <th>Repository</th>
                        <th>Type</th>
                        <th>State</th>
                        <th>Title</th>
                        <th>Assigned</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboardData.github.length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ textAlign: 'center', color: 'hsl(var(--text-muted))' }}>No issue activity.</td>
                        </tr>
                      ) : (
                        dashboardData.github.map(item => (
                          <tr key={item.id}>
                            <td style={{ fontWeight: 600, color: 'hsl(var(--text-secondary))' }}>{item.repo}</td>
                            <td style={{ fontSize: '0.75rem' }}>{item.type}</td>
                            <td>
                              <span style={{
                                fontSize: '0.7rem',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                background: item.state === 'open' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                color: item.state === 'open' ? 'hsl(var(--status-done))' : 'rgb(239, 68, 68)',
                                border: item.state === 'open' ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)'
                              }}>{item.state}</span>
                            </td>
                            <td>{item.title}</td>
                            <td style={{ color: 'hsl(var(--text-muted))' }}>
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <User size={12} /> {item.assigned_to}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* WIDGET: EMAIL INBOX */}
              <div className="glass-panel" style={{ gridColumn: 'span 5', padding: '24px', display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1rem' }}>
                    <Mail size={18} color="hsl(var(--accent-violet))" />
                    Priority Inbox & Mail
                  </h3>
                  <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))', fontWeight: 600 }}>local_hub.gmail</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, overflowY: 'auto' }}>
                  {dashboardData.gmail.length === 0 ? (
                    <div style={{ textAlign: 'center', color: 'hsl(var(--text-muted))', margin: 'auto' }}>No emails found.</div>
                  ) : (
                    dashboardData.gmail.map(mail => (
                      <div key={mail.id} style={{
                        padding: '12px',
                        borderRadius: '10px',
                        background: mail.is_unread ? 'hsl(var(--primary) / 0.03)' : 'hsl(var(--bg-surface) / 0.5)',
                        border: mail.is_unread ? '1px solid hsl(var(--primary) / 0.3)' : '1px solid hsl(var(--border-glass))',
                        position: 'relative'
                      }}>
                        {mail.is_unread && (
                          <div style={{
                            position: 'absolute',
                            top: '12px',
                            right: '12px',
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            background: 'hsl(var(--primary))',
                            boxShadow: '0 0 10px hsl(var(--primary))'
                          }}></div>
                        )}
                        <div style={{ display: 'flex', justifyItems: 'space-between', marginBottom: '4px' }}>
                          <span style={{ fontSize: '0.85rem', fontWeight: mail.is_unread ? 'bold' : 'normal', color: 'hsl(var(--text-primary))' }}>
                            {mail.sender}
                          </span>
                        </div>
                        <h4 style={{ fontSize: '0.8rem', fontWeight: mail.is_unread ? 600 : 500, color: 'hsl(var(--text-secondary))' }}>
                          {mail.subject}
                        </h4>
                        <p style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))', marginTop: '4px', textOverflow: 'ellipsis', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                          {mail.body}
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                          <span style={{
                            fontSize: '0.65rem',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            background: 'hsl(var(--bg-surface))',
                            color: 'hsl(var(--text-muted))'
                          }}>{mail.label}</span>
                          <span style={{ fontSize: '0.65rem', color: 'hsl(var(--text-muted))' }}>
                            {new Date(mail.received_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>
          )}

          {/* VIEW: AI AGENT CHAT */}
          {activeTab === 'agent' && (
            <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 170px)', gap: '16px' }}>
              
              {/* Chat Messages Log */}
              <div className="glass-panel" style={{ flex: 1, padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {chatMessages.map(msg => (
                  <div key={msg.id} style={{
                    alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                    maxWidth: msg.sender === 'user' ? '70%' : '85%',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: msg.sender === 'user' ? 'flex-end' : 'flex-start'
                  }}>
                    <span style={{ fontSize: '0.7rem', color: 'hsl(var(--text-muted))', marginBottom: '4px' }}>
                      {msg.sender === 'user' ? 'You' : 'ReefFlow Workflow Agent'} • {msg.timestamp}
                    </span>
                    
                    <div style={{
                      padding: '16px',
                      borderRadius: '16px',
                      borderTopRightRadius: msg.sender === 'user' ? '4px' : '16px',
                      borderTopLeftRadius: msg.sender === 'agent' ? '4px' : '16px',
                      background: msg.sender === 'user' ? 'hsl(var(--primary) / 0.1)' : 'hsl(var(--bg-surface))',
                      border: msg.sender === 'user' ? '1px solid hsl(var(--primary) / 0.3)' : '1px solid hsl(var(--border-glass))',
                      whiteSpace: 'pre-line',
                      fontSize: '0.9rem',
                      lineHeight: '1.5'
                    }}>
                      {msg.text}

                      {/* RENDER INLINE AGENT INSIGHTS (SQL + DATA TABLE) */}
                      {msg.sender === 'agent' && msg.sql && (
                        <div style={{ marginTop: '16px', borderTop: '1px solid hsl(var(--border-glass))', paddingTop: '12px' }}>
                          
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.75rem', color: 'hsl(var(--accent-violet))', fontWeight: 600, marginBottom: '8px' }}>
                            <Terminal size={12} />
                            GENERATED SQL ({msg.mode === 'ai' ? 'Gemini AI Model' : 'Offline Route Rule'})
                          </div>
                          
                          <code style={{
                            display: 'block',
                            background: 'hsl(var(--bg-base))',
                            padding: '10px',
                            borderRadius: '6px',
                            fontFamily: 'Consolas, monospace',
                            fontSize: '0.75rem',
                            color: '#00e676',
                            border: '1px solid hsl(var(--border-glass))',
                            overflowX: 'auto',
                            marginBottom: '12px'
                          }}>
                            {msg.sql}
                          </code>

                          {msg.data && Array.isArray(msg.data) && msg.data.length > 0 ? (
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.75rem', color: 'hsl(var(--text-secondary))', fontWeight: 600, marginBottom: '6px' }}>
                                <Database size={12} />
                                QUERY RESULTS ({msg.data.length} rows returned)
                              </div>
                              <div className="table-container" style={{ maxHeight: '180px', overflowY: 'auto' }}>
                                <table className="custom-table" style={{ fontSize: '0.75rem' }}>
                                  <thead>
                                    <tr>
                                      {Object.keys(msg.data[0]).map(key => <th key={key}>{key}</th>)}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {msg.data.map((row, i) => (
                                      <tr key={i}>
                                        {Object.values(row).map((val, idx) => (
                                          <td key={idx}>{val === true ? 'true' : val === false ? 'false' : String(val)}</td>
                                        ))}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          ) : msg.data && (
                            <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))' }}>No database rows returned or empty dataset.</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {chatLoading && (
                  <div style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '8px', color: 'hsl(var(--text-muted))', fontSize: '0.85rem' }}>
                    <RefreshCw className="spin-anim" size={14} />
                    Agent is querying Coral SQL database...
                  </div>
                )}
              </div>

              {/* Suggested Prompt Pills */}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', padding: '0 4px', marginBottom: '4px' }}>
                {[
                  "What should I work on today?",
                  "Show my high priority tasks",
                  "Do I have any unread emails?",
                  "Show open issues in GitHub"
                ].map((promptText, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setChatInput(promptText);
                    }}
                    disabled={chatLoading}
                    style={{
                      fontSize: '0.75rem',
                      background: 'hsl(var(--bg-glass))',
                      border: '1px solid hsl(var(--border-glass))',
                      borderRadius: '20px',
                      color: 'hsl(var(--text-secondary))',
                      padding: '6px 14px',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.borderColor = 'hsl(var(--primary))';
                      e.currentTarget.style.color = 'white';
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.borderColor = 'hsl(var(--border-glass))';
                      e.currentTarget.style.color = 'hsl(var(--text-secondary))';
                    }}
                  >
                    {promptText}
                  </button>
                ))}
              </div>

              {/* Chat Input form */}
              <form onSubmit={handleSendChatMessage} className="glass-panel" style={{
                display: 'flex',
                padding: '8px',
                borderRadius: '12px',
                gap: '8px',
                background: 'hsl(var(--bg-surface) / 0.8)'
              }}>
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask the Agent... (e.g. 'Show calendar events' or 'What are my unread emails?')"
                  disabled={chatLoading}
                  style={{
                    flex: 1,
                    background: 'transparent',
                    border: 'none',
                    padding: '12px 16px',
                    color: 'white',
                    outline: 'none',
                    fontSize: '0.9rem'
                  }}
                />
                <button
                  type="submit"
                  disabled={chatLoading || !chatInput.trim()}
                  style={{
                    background: 'hsl(var(--primary))',
                    color: 'black',
                    border: 'none',
                    borderRadius: '8px',
                    width: '42px',
                    height: '42px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    opacity: !chatInput.trim() ? 0.6 : 1
                  }}>
                  <Send size={18} />
                </button>
              </form>
            </div>
          )}

          {/* VIEW: SQL CONSOLE */}
          {activeTab === 'console' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              
              <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <h3 style={{ fontSize: '1rem', color: 'hsl(var(--text-primary))' }}>Query Editor</h3>
                
                <div style={{ position: 'relative' }}>
                  <textarea
                    value={sqlQuery}
                    onChange={(e) => setSqlQuery(e.target.value)}
                    style={{
                      width: '100%',
                      height: '140px',
                      background: 'hsl(var(--bg-base))',
                      color: '#00e676',
                      border: '1px solid hsl(var(--border-glass))',
                      borderRadius: '12px',
                      padding: '16px',
                      fontFamily: 'Consolas, monospace',
                      fontSize: '0.9rem',
                      lineHeight: '1.5',
                      outline: 'none',
                      resize: 'vertical'
                    }}
                  />
                  <button
                    onClick={() => handleConsoleExecute()}
                    disabled={loading || !sqlQuery.trim()}
                    style={{
                      position: 'absolute',
                      bottom: '16px',
                      right: '16px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      background: 'hsl(var(--primary))',
                      color: 'black',
                      border: 'none',
                      padding: '10px 20px',
                      borderRadius: '8px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      fontSize: '0.85rem',
                      boxShadow: '0 0 10px hsl(var(--primary) / 0.3)'
                    }}>
                    <Play size={14} fill="black" />
                    Run Query
                  </button>
                </div>

                {/* History Quick Links */}
                <div>
                  <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))', fontWeight: 600, display: 'block', marginBottom: '8px' }}>
                    RECENT QUERY HISTORY
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {sqlHistory.map((hist, index) => (
                      <button
                        key={index}
                        onClick={() => {
                          setSqlQuery(hist);
                          handleConsoleExecute(hist);
                        }}
                        style={{
                          fontSize: '0.7rem',
                          background: 'hsl(var(--bg-surface))',
                          border: '1px solid hsl(var(--border-glass))',
                          borderRadius: '6px',
                          color: 'hsl(var(--text-secondary))',
                          padding: '6px 12px',
                          fontFamily: 'Consolas, monospace',
                          cursor: 'pointer',
                          transition: 'all 0.2s',
                          whiteSpace: 'nowrap',
                          maxWidth: '220px',
                          textOverflow: 'ellipsis',
                          overflow: 'hidden'
                        }}>
                        {hist}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Console Results Panel */}
              <div className="glass-panel" style={{ padding: '24px', minHeight: '260px', display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ fontSize: '1rem', color: 'hsl(var(--text-primary))' }}>Execution Output</h3>
                  {queryTime && sqlResult && (
                    <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))' }}>
                      Query finished in <strong>{queryTime}ms</strong> returning <strong>{sqlResult.length} rows</strong>
                    </span>
                  )}
                </div>

                {loading && (
                  <div style={{ margin: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', color: 'hsl(var(--text-muted))' }}>
                    <RefreshCw className="spin-anim" size={24} />
                    <span>Executing SQL Statement...</span>
                  </div>
                )}

                {!loading && !sqlResult && (
                  <div style={{ margin: 'auto', textAlign: 'center', color: 'hsl(var(--text-muted))' }}>
                    <Terminal size={32} style={{ marginBottom: '12px' }} />
                    <p style={{ fontSize: '0.85rem' }}>Write a SELECT query and click Run Query to view tabular results.</p>
                  </div>
                )}

                {!loading && sqlResult && Array.isArray(sqlResult) && sqlResult.length === 0 && (
                  <div style={{ margin: 'auto', textAlign: 'center', color: 'hsl(var(--text-muted))' }}>
                    <p style={{ fontSize: '0.85rem' }}>Query executed successfully, but returned 0 rows.</p>
                  </div>
                )}

                {!loading && sqlResult && Array.isArray(sqlResult) && sqlResult.length > 0 && (
                  <div className="table-container" style={{ flex: 1 }}>
                    <table className="custom-table">
                      <thead>
                        <tr>
                          {Object.keys(sqlResult[0]).map(key => <th key={key}>{key}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {sqlResult.map((row, i) => (
                          <tr key={i}>
                            {Object.values(row).map((val, idx) => (
                              <td key={idx}>{val === true ? 'true' : val === false ? 'false' : String(val)}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {!loading && sqlResult && !Array.isArray(sqlResult) && sqlResult.raw && (
                  <pre style={{
                    background: '#090d16',
                    padding: '16px',
                    borderRadius: '8px',
                    fontFamily: 'Consolas, monospace',
                    fontSize: '0.8rem',
                    color: 'white',
                    overflowX: 'auto'
                  }}>
                    {sqlResult.raw}
                  </pre>
                )}
              </div>

            </div>
          )}

          {/* VIEW: SOURCE SCHEMAS */}
          {activeTab === 'sources' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              
              {/* Sub Navigation Bar for Sources tab */}
              <div style={{ display: 'flex', gap: '12px', borderBottom: '1px solid hsl(var(--border-glass))', paddingBottom: '12px' }}>
                <button 
                  onClick={() => setSourcesSubTab('schemas')}
                  style={{
                    fontSize: '0.85rem',
                    background: sourcesSubTab === 'schemas' ? 'hsl(var(--primary) / 0.1)' : 'transparent',
                    color: sourcesSubTab === 'schemas' ? 'hsl(var(--primary))' : 'hsl(var(--text-secondary))',
                    border: sourcesSubTab === 'schemas' ? '1px solid hsl(var(--primary) / 0.3)' : '1px solid transparent',
                    borderRadius: '8px',
                    padding: '8px 16px',
                    cursor: 'pointer',
                    fontWeight: 600,
                    transition: 'all 0.2s'
                  }}>
                  Table Schemas
                </button>
                <button 
                  onClick={() => setSourcesSubTab('inputs')}
                  style={{
                    fontSize: '0.85rem',
                    background: sourcesSubTab === 'inputs' ? 'hsl(var(--primary) / 0.1)' : 'transparent',
                    color: sourcesSubTab === 'inputs' ? 'hsl(var(--primary))' : 'hsl(var(--text-secondary))',
                    border: sourcesSubTab === 'inputs' ? '1px solid hsl(var(--primary) / 0.3)' : '1px solid transparent',
                    borderRadius: '8px',
                    padding: '8px 16px',
                    cursor: 'pointer',
                    fontWeight: 600,
                    transition: 'all 0.2s'
                  }}>
                  Secrets & Variable Inputs
                </button>
                <button 
                  onClick={() => setSourcesSubTab('filters')}
                  style={{
                    fontSize: '0.85rem',
                    background: sourcesSubTab === 'filters' ? 'hsl(var(--primary) / 0.1)' : 'transparent',
                    color: sourcesSubTab === 'filters' ? 'hsl(var(--primary))' : 'hsl(var(--text-secondary))',
                    border: sourcesSubTab === 'filters' ? '1px solid hsl(var(--primary) / 0.3)' : '1px solid transparent',
                    borderRadius: '8px',
                    padding: '8px 16px',
                    cursor: 'pointer',
                    fontWeight: 600,
                    transition: 'all 0.2s'
                  }}>
                  Table Query Filters
                </button>
              </div>

              {sourcesSubTab === 'schemas' && (
                <div className="glass-panel" style={{ padding: '24px' }}>
                  <h3 style={{ fontSize: '1rem', color: 'hsl(var(--text-primary))', marginBottom: '12px' }}>
                    Registered Tables Schema Explorer
                  </h3>
                  <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))', marginBottom: '24px' }}>
                    These are the schemas and tables currently loaded in your Coral SQL runtime. You can perform queries against these tables in the Console or Agent.
                  </p>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    {sources.length === 0 ? (
                      <div style={{ padding: '24px', textAlign: 'center', color: 'hsl(var(--text-muted))' }}>
                        No schemas loaded. Sync engine or check Coral configuration.
                      </div>
                    ) : (
                      sources.map((src, index) => (
                        <div key={index} style={{
                          border: '1px solid hsl(var(--border-glass))',
                          borderRadius: '12px',
                          overflow: 'hidden'
                        }}>
                          {/* Table Header */}
                          <div style={{
                            background: 'hsl(var(--bg-surface))',
                            padding: '14px 20px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            borderBottom: '1px solid hsl(var(--border-glass))'
                          }}>
                            <div>
                              <span style={{
                                fontSize: '0.75rem',
                                background: 'hsl(var(--primary) / 0.15)',
                                color: 'hsl(var(--primary))',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                fontWeight: 'bold',
                                marginRight: '12px'
                              }}>{src.schema}</span>
                              <strong style={{ fontSize: '0.95rem' }}>{src.table}</strong>
                            </div>
                            <span style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))' }}>
                              {src.description}
                            </span>
                          </div>

                          {/* Column details */}
                          <div style={{ padding: '16px 20px', background: 'hsl(var(--bg-glass) / 0.2)' }}>
                            <div style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(12, 1fr)',
                              fontSize: '0.75rem',
                              color: 'hsl(var(--text-muted))',
                              fontWeight: 'bold',
                              paddingBottom: '8px',
                              borderBottom: '1px dashed hsl(var(--border-glass))',
                              marginBottom: '8px'
                            }}>
                              <div style={{ gridColumn: 'span 4' }}>COLUMN NAME</div>
                              <div style={{ gridColumn: 'span 3' }}>DATA TYPE</div>
                              <div style={{ gridColumn: 'span 5' }}>DESCRIPTION</div>
                            </div>

                            {src.columns.map((col, idx) => (
                              <div key={idx} style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(12, 1fr)',
                                fontSize: '0.8rem',
                                padding: '6px 0',
                                borderBottom: idx === src.columns.length - 1 ? 'none' : '1px solid hsl(var(--border-glass) / 0.3)'
                              }}>
                                <div style={{ gridColumn: 'span 4', fontFamily: 'Consolas, monospace', color: 'white', fontWeight: 600 }}>{col.name}</div>
                                <div style={{ gridColumn: 'span 3', color: 'hsl(var(--accent-violet))', fontFamily: 'Consolas, monospace' }}>{col.type}</div>
                                <div style={{ gridColumn: 'span 5', color: 'hsl(var(--text-secondary))' }}>{col.description}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {sourcesSubTab === 'inputs' && (
                <div className="glass-panel" style={{ padding: '24px' }}>
                  <h3 style={{ fontSize: '1rem', color: 'hsl(var(--text-primary))', marginBottom: '12px' }}>
                    System Inputs & Secrets Configurator
                  </h3>
                  <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))', marginBottom: '24px' }}>
                    These inputs are declared in Coral's workspace registry. Coral prompts or checks environment variables for these values during connection.
                  </p>

                  <div className="table-container">
                    <table className="custom-table">
                      <thead>
                        <tr>
                          <th>Schema</th>
                          <th>Variable Key</th>
                          <th>Kind</th>
                          <th>Status</th>
                          <th>Required</th>
                          <th>Description Hint</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inputs.length === 0 ? (
                          <tr><td colSpan={6} style={{ textAlign: 'center', color: 'hsl(var(--text-muted))' }}>No input variables defined.</td></tr>
                        ) : (
                          inputs.map((input, idx) => (
                            <tr key={idx}>
                              <td style={{ fontWeight: 600 }}>{input.schema_name}</td>
                              <td style={{ fontFamily: 'Consolas, monospace', color: 'hsl(var(--primary))' }}>{input.key}</td>
                              <td>
                                <span style={{
                                  fontSize: '0.7rem',
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  background: 'hsl(var(--bg-surface))',
                                  color: 'hsl(var(--text-secondary))'
                                }}>{input.kind}</span>
                              </td>
                              <td>
                                <span style={{
                                  fontSize: '0.7rem',
                                  padding: '3px 8px',
                                  borderRadius: '12px',
                                  background: input.is_set ? 'rgba(34, 197, 94, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                                  color: input.is_set ? 'hsl(var(--status-done))' : 'hsl(var(--status-progress))',
                                  fontWeight: 600
                                }}>
                                  {input.is_set ? '✓ Configured' : '⚠ Missing'}
                                </span>
                              </td>
                              <td>
                                <span style={{
                                  fontSize: '0.7rem',
                                  color: input.required ? 'rgb(239, 68, 68)' : 'hsl(var(--text-muted))',
                                  fontWeight: input.required ? 'bold' : 'normal'
                                }}>{input.required ? 'Required' : 'Optional'}</span>
                              </td>
                              <td style={{ color: 'hsl(var(--text-secondary))', fontSize: '0.8rem' }}>{input.hint || 'No helper hint configured.'}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {sourcesSubTab === 'filters' && (
                <div className="glass-panel" style={{ padding: '24px' }}>
                  <h3 style={{ fontSize: '1rem', color: 'hsl(var(--text-primary))', marginBottom: '12px' }}>
                    Optimized Table Filter Capabilities
                  </h3>
                  <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))', marginBottom: '24px' }}>
                    These query filters are optimized by Coral's backends. Filtering on these fields translates queries into native indexed filters.
                  </p>

                  <div className="table-container">
                    <table className="custom-table">
                      <thead>
                        <tr>
                          <th>Schema</th>
                          <th>Table Name</th>
                          <th>Filter Field</th>
                          <th>Mode</th>
                          <th>Required</th>
                          <th>Type</th>
                          <th>Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filters.length === 0 ? (
                          <tr><td colSpan={7} style={{ textAlign: 'center', color: 'hsl(var(--text-muted))' }}>No optimized query filters configured.</td></tr>
                        ) : (
                          filters.map((filter, idx) => (
                            <tr key={idx}>
                              <td style={{ fontWeight: 600 }}>{filter.schema_name}</td>
                              <td>{filter.table_name}</td>
                              <td style={{ fontFamily: 'Consolas, monospace', color: 'hsl(var(--primary))' }}>{filter.filter_name}</td>
                              <td>
                                <span style={{
                                  fontFamily: 'Consolas, monospace',
                                  fontSize: '0.75rem',
                                  padding: '2px 6px',
                                  background: 'hsl(var(--bg-surface))',
                                  color: 'hsl(var(--text-secondary))',
                                  borderRadius: '4px'
                                }}>{filter.filter_mode}</span>
                              </td>
                              <td>
                                <span style={{
                                  fontSize: '0.7rem',
                                  color: filter.is_required ? 'rgb(239, 68, 68)' : 'hsl(var(--text-muted))',
                                  fontWeight: filter.is_required ? 'bold' : 'normal'
                                }}>{filter.is_required ? 'Required' : 'Optional'}</span>
                              </td>
                              <td style={{ fontFamily: 'Consolas, monospace', fontSize: '0.75rem', color: 'hsl(var(--accent-violet))' }}>{filter.data_type}</td>
                              <td style={{ color: 'hsl(var(--text-muted))', fontSize: '0.8rem' }}>{filter.description || 'No description.'}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}


              {/* manifest view card */}
              <div className="glass-panel" style={{ padding: '24px' }}>
                <h3 style={{ fontSize: '1rem', color: 'hsl(var(--text-primary))', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileText size={18} />
                  Coral Source Manifest Specification
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))', marginBottom: '16px' }}>
                  The local schemas above are configured via the YAML source specification below, located at:
                  <br />
                  <code style={{ fontSize: '0.75rem', color: 'hsl(var(--primary))' }}>./workspace_sources/coral_sources.yaml</code>
                </p>
                <div style={{
                  background: '#090d16',
                  padding: '16px',
                  borderRadius: '10px',
                  border: '1px solid hsl(var(--border-glass))',
                  maxHeight: '300px',
                  overflowY: 'auto'
                }}>
                  <pre style={{ fontFamily: 'Consolas, monospace', fontSize: '0.75rem', color: 'hsl(var(--text-secondary))', lineHeight: '1.4' }}>
{`name: local_hub
version: 0.1.0
dsl_version: 3
description: Query local developer workspace agenda, tasks, GitHub repositories, and Gmail.
backend: file
tables:
  - name: calendar
    description: Daily developer agenda and events
    format: json
    source:
      location: file:///c:/Users/Rushabh Mahajan/.../local_calendar.json
    columns:
      - name: id (type: Int64)
      - name: summary (type: Utf8)
      - name: start_time (type: Utf8)
      ...
  - name: tasks
    format: json
    ...
  - name: github
    format: json
    ...
  - name: gmail
    format: json
    ...`}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: SETTINGS */}
          {activeTab === 'settings' && (
            <div className="glass-panel" style={{ padding: '32px', maxWidth: '650px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
                <Key size={24} color="hsl(var(--primary))" />
                <h3 style={{ fontSize: '1.2rem' }}>Copilot & LLM Setup</h3>
              </div>

              <p style={{ fontSize: '0.85rem', color: 'hsl(var(--text-secondary))', lineHeight: '1.6', marginBottom: '24px' }}>
                To enable **dynamic schema-aware natural language to SQL translation**, configure a Gemini API key. 
                With an active key, the AI Agent will read your custom table structures, write perfect SQL queries, and summarize the returned database results.
                <br /><br />
                <em>If no API key is provided, the agent will operate in Offline Mode using a local semantic router for standard queries (calendar, tasks, GitHub, email).</em>
              </p>

              <form onSubmit={saveConfig} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'hsl(var(--text-primary))' }}>
                    Gemini API Key
                  </label>
                  <input
                    type="password"
                    value={config.apiKeyInput}
                    onChange={(e) => setConfig(prev => ({ ...prev, apiKeyInput: e.target.value }))}
                    placeholder="Enter your GEMINI_API_KEY..."
                    style={{
                      background: 'hsl(var(--bg-base))',
                      color: 'white',
                      border: '1px solid hsl(var(--border-glass))',
                      borderRadius: '8px',
                      padding: '12px 16px',
                      fontSize: '0.9rem',
                      outline: 'none',
                      transition: 'border-color 0.2s'
                    }}
                  />
                  <span style={{ fontSize: '0.7rem', color: 'hsl(var(--text-muted))' }}>
                    Your API key is stored locally in `workspace_data/config.json` and is only used to connect to `generativelanguage.googleapis.com`.
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
                  <button
                    type="submit"
                    disabled={loading}
                    style={{
                      background: 'hsl(var(--primary))',
                      color: 'black',
                      border: 'none',
                      padding: '12px 24px',
                      borderRadius: '8px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      fontSize: '0.85rem',
                      boxShadow: '0 0 10px hsl(var(--primary) / 0.25)'
                    }}>
                    Save Settings
                  </button>
                  
                  {config.hasApiKey && (
                    <button
                      type="button"
                      onClick={async () => {
                        setConfig(prev => ({ ...prev, apiKeyInput: '' }));
                        // Save empty key
                        await fetch('http://localhost:5000/api/config', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ geminiApiKey: '' })
                        });
                        setConfig(prev => ({ ...prev, hasApiKey: false }));
                        alert('API Key removed. Switched to offline semantic routing.');
                      }}
                      style={{
                        background: 'transparent',
                        border: '1px solid rgb(239, 68, 68)',
                        color: 'rgb(239, 68, 68)',
                        padding: '12px 24px',
                        borderRadius: '8px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        fontSize: '0.85rem'
                      }}>
                      Delete API Key
                    </button>
                  )}
                </div>
              </form>

              <div style={{
                marginTop: '32px',
                paddingTop: '24px',
                borderTop: '1px solid hsl(var(--border-glass))',
                display: 'flex',
                gap: '12px',
                fontSize: '0.75rem',
                color: 'hsl(var(--text-muted))'
              }}>
                <Shield size={16} />
                <span>Security Notice: Keys are held locally in your project workspace directory and never transmitted to external dashboard servers.</span>
              </div>
            </div>
          )}

          </div>

          {/* FOOTER */}
          <footer style={{
            marginTop: '64px',
            paddingTop: '32px',
            borderTop: '1px solid hsl(var(--border-glass))',
            display: 'flex',
            flexDirection: 'column',
            gap: '24px',
            fontSize: '0.8rem',
            color: 'hsl(var(--text-muted))'
          }}>
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              gap: '32px'
            }}>
              {/* Col 1: System */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '160px' }}>
                <h4 style={{ color: 'hsl(var(--text-primary))', fontSize: '0.85rem', fontWeight: 600 }}>CORAL SYSTEM</h4>
                <a href="https://github.com/withcoral/coral" target="_blank" rel="noopener noreferrer" style={{ color: 'hsl(var(--text-secondary))', textDecoration: 'none', transition: 'color 0.2s' }} onMouseOver={e=>e.target.style.color='hsl(var(--primary))'} onMouseOut={e=>e.target.style.color='hsl(var(--text-secondary))'}>Coral GitHub Repository</a>
                <a href="https://withcoral.com" target="_blank" rel="noopener noreferrer" style={{ color: 'hsl(var(--text-secondary))', textDecoration: 'none', transition: 'color 0.2s' }} onMouseOver={e=>e.target.style.color='hsl(var(--primary))'} onMouseOut={e=>e.target.style.color='hsl(var(--text-secondary))'}>Official Documentation</a>
                <a href="https://github.com/withcoral/coral/blob/main/crates/coral-spec/src/schema/source_manifest.schema.json" target="_blank" rel="noopener noreferrer" style={{ color: 'hsl(var(--text-secondary))', textDecoration: 'none', transition: 'color 0.2s' }} onMouseOver={e=>e.target.style.color='hsl(var(--primary))'} onMouseOut={e=>e.target.style.color='hsl(var(--text-secondary))'}>Source Manifest Schema</a>
              </div>

              {/* Col 2: Workspace */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '160px' }}>
                <h4 style={{ color: 'hsl(var(--text-primary))', fontSize: '0.85rem', fontWeight: 600 }}>WORKSPACE DATA</h4>
                <span style={{ color: 'hsl(var(--text-secondary))' }}>Schema: <code>local_hub</code></span>
                <span style={{ color: 'hsl(var(--text-secondary))' }}>Tables: <code>calendar</code>, <code>tasks</code>, <code>github</code>, <code>gmail</code></span>
              </div>

              {/* Col 3: Quick Links */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '200px' }}>
                <h4 style={{ color: 'hsl(var(--text-primary))', fontSize: '0.85rem', fontWeight: 600 }}>USEFUL QUERIES</h4>
                <button onClick={() => { setActiveTab('console'); setSqlQuery('SELECT * FROM coral.tables'); handleConsoleExecute('SELECT * FROM coral.tables'); }} style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left', color: 'hsl(var(--text-secondary))', cursor: 'pointer', fontFamily: 'Consolas, monospace', fontSize: '0.75rem' }} onMouseOver={e=>e.target.style.color='hsl(var(--primary))'} onMouseOut={e=>e.target.style.color='hsl(var(--text-secondary))'}>SELECT * FROM coral.tables</button>
                <button onClick={() => { setActiveTab('console'); setSqlQuery('SELECT * FROM coral.inputs'); handleConsoleExecute('SELECT * FROM coral.inputs'); }} style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left', color: 'hsl(var(--text-secondary))', cursor: 'pointer', fontFamily: 'Consolas, monospace', fontSize: '0.75rem' }} onMouseOver={e=>e.target.style.color='hsl(var(--primary))'} onMouseOut={e=>e.target.style.color='hsl(var(--text-secondary))'}>SELECT * FROM coral.inputs</button>
              </div>
            </div>

            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              borderTop: '1px solid hsl(var(--border-glass) / 0.5)',
              paddingTop: '16px',
              fontSize: '0.75rem',
              gap: '6px'
            }}>
              <span style={{ 
                fontFamily: 'var(--font-display)', 
                fontWeight: 600,
                background: 'linear-gradient(to right, #00e676, #7c4dff)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent'
              }}>
                Made with ❤️ by Aditya Mahajan
              </span>
              <span style={{ fontSize: '0.7rem', color: 'hsl(var(--text-muted))' }}>Workspace Local Mode (Offline-First)</span>
            </div>
          </footer>

        </div>

      </main>

      {/* Global CSS Inject for Animations */}
      <style>{`
        .spin-anim {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>

    </div>
    </>
  );
}
