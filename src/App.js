import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from './supabaseClient';
import { motion, AnimatePresence } from 'framer-motion';
import { Canvas, useFrame } from '@react-three/fiber';
import { Sphere, MeshDistortMaterial, Float } from '@react-three/drei';

// --- 1. THE 3D BACKGROUND COMPONENT ---
function AnimatedBackground() {
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', zIndex: -1, background: '#0f172a' }}>
      <Canvas camera={{ position: [0, 0, 5] }}>
        <ambientLight intensity={1} />
        <pointLight position={[10, 10, 10]} intensity={1.5} />
        <Float speed={2} rotationIntensity={1} floatIntensity={2}>
          <FloatingShape position={[-2, 1, -1]} color="#3b82f6" speed={1.2} size={1} />
        </Float>
        <Float speed={3} rotationIntensity={2} floatIntensity={1.5}>
          <FloatingShape position={[2, -1.5, -2]} color="#6366f1" speed={0.8} size={1.2} />
        </Float>
      </Canvas>
    </div>
  );
}

function FloatingShape({ position, color, speed, size }) {
  const mesh = useRef();
  useFrame(() => {
    mesh.current.rotation.x = mesh.current.rotation.y += 0.005;
  });
  return (
    <Sphere ref={mesh} args={[size, 100, 200]} position={position}>
      <MeshDistortMaterial color={color} speed={speed} distort={0.5} roughness={0.2} metalness={0.8} />
    </Sphere>
  );
}

// --- 2. THE MAIN APP COMPONENT ---
export default function App() {
  const [session, setSession] = useState(null);
  const [folders, setFolders] = useState([]);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [notes, setNotes] = useState([]);
  const [newNote, setNewNote] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [view, setView] = useState('dashboard');
  const [error, setError] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setSession(session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => setSession(session));
    return () => subscription.unsubscribe();
  }, []);

  const fetchNotes = useCallback(async () => {
    let query = supabase.from('notes').select('*').order('inserted_at', { ascending: false });
    if (selectedFolder) query = query.eq('folder_id', selectedFolder);
    else query = query.is('folder_id', null);
    const { data } = await query;
    setNotes(data || []);
  }, [selectedFolder]);

  const fetchFolders = useCallback(async () => {
    const { data } = await supabase.from('folders').select('*').order('name');
    setFolders(data || []);
  }, []);

  useEffect(() => {
    if (session) { fetchFolders(); fetchNotes(); }
  }, [session, fetchFolders, fetchNotes]);

  async function handleFolderCreate(e) {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await supabase.from('folders').insert([{ name: newFolderName, user_id: session.user.id }]);
    setNewFolderName('');
    fetchFolders();
  }

  async function handleNoteSubmit(e) {
    e.preventDefault();
    if (!newNote.trim()) return;
    setError(null);

    const fileInput = document.getElementById('fileInput');
    const file = fileInput?.files[0];
    let fileUrl = null;

    if (file) {
      if (file.size / (1024 * 1024) > 50) {
        setError("File too large (Max 50MB)");
        return;
      }
      setUploading(true);
      const filePath = `${session.user.id}/${Math.random()}.${file.name.split('.').pop()}`;
      const { error: upErr } = await supabase.storage.from('files').upload(filePath, file);
      if (!upErr) {
        const { data } = supabase.storage.from('files').getPublicUrl(filePath);
        fileUrl = data.publicUrl;
      }
    } else { setUploading(true); }

    if (editingId) {
      const updateData = { content: newNote };
      if (fileUrl) updateData.file_url = fileUrl;
      await supabase.from('notes').update(updateData).eq('id', editingId);
      setEditingId(null);
    } else {
      await supabase.from('notes').insert([{ 
        content: newNote, user_id: session.user.id, 
        folder_id: selectedFolder, file_url: fileUrl 
      }]);
    }

    setNewNote('');
    if (fileInput) fileInput.value = '';
    setUploading(false);
    fetchNotes();
  }

  async function deleteNote(id) {
    await supabase.from('notes').delete().eq('id', id);
    fetchNotes();
  }

  const styles = {
    container: { display: 'flex', minHeight: '100vh', fontFamily: "'Inter', sans-serif", overflow: 'hidden' },
    sidebar: { 
      width: '280px', background: 'rgba(15, 23, 42, 0.9)', backdropFilter: 'blur(10px)', 
      padding: '40px 24px', borderRight: '1px solid rgba(255,255,255,0.1)', 
      display: 'flex', flexDirection: 'column', zIndex: 10 
    },
    folderBtn: (active) => ({
      padding: '12px 16px', borderRadius: '12px', cursor: 'pointer', marginBottom: '8px',
      background: active ? 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)' : 'transparent', 
      color: active ? '#fff' : '#94a3b8', fontWeight: active ? '600' : '500', 
      border: 'none', textAlign: 'left', width: '100%', transition: '0.3s'
    }),
    main: { flex: 1, position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '40px', perspective: '1000px' },
    card: {
      background: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(20px)',
      borderRadius: '32px', padding: '40px', width: '100%', maxWidth: '650px',
      boxShadow: '0 25px 50px rgba(0,0,0,0.3)', color: '#1e293b'
    },
    input: { width: '100%', padding: '16px', borderRadius: '14px', border: '1px solid #ddd', marginBottom: '10px', boxSizing: 'border-box' }
  };

  if (!session) return (
    <div style={{ height: '100vh', width: '100vw', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      <AnimatedBackground />
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} style={styles.card}>
        <h1 style={{ textAlign: 'center', marginBottom: '20px' }}>Student Hub</h1>
        <button onClick={() => supabase.auth.signInWithOAuth({ provider: 'google' })} style={{ width: '100%', padding: '16px', borderRadius: '14px', border: 'none', background: '#3b82f6', color: '#fff', fontWeight: 'bold', cursor: 'pointer' }}>Sign In with Google</button>
      </motion.div>
    </div>
  );

  return (
    <div style={styles.container}>
      <AnimatedBackground />
      
      <div style={styles.sidebar}>
        <h2 style={{ color: '#fff', fontSize: '24px', marginBottom: '30px', fontWeight: '800' }}>Subject Hub</h2>
        <button style={styles.folderBtn(selectedFolder === null)} onClick={() => {setSelectedFolder(null); setView('dashboard');}}>📁 General Notes</button>
        {folders.map(f => (
          <button key={f.id} style={styles.folderBtn(selectedFolder === f.id)} onClick={() => {setSelectedFolder(f.id); setView('dashboard');}}>📂 {f.name}</button>
        ))}
        <form onSubmit={handleFolderCreate} style={{ marginTop: '20px' }}>
          <input style={{ width: '100%', padding: '10px', borderRadius: '10px', background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', outline: 'none' }} placeholder="+ New Subject" value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} />
        </form>
        <div style={{ marginTop: 'auto', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '20px' }}>
          <button onClick={() => setView('about')} style={{ color: view === 'about' ? '#3b82f6' : '#94a3b8', background: 'none', border: 'none', cursor: 'pointer', marginBottom: '10px', fontWeight: 'bold', fontSize: '15px' }}>About Project</button>
          <button onClick={() => supabase.auth.signOut()} style={{ color: '#f87171', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}>Sign Out</button>
        </div>
      </div>

      <main style={styles.main}>
        <AnimatePresence mode="wait">
          <motion.div
            key={view + selectedFolder}
            initial={{ rotateY: 90, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            exit={{ rotateY: -90, opacity: 0 }}
            transition={{ duration: 0.6, type: 'spring', damping: 20 }}
            style={styles.card}
          >
            {view === 'dashboard' ? (
              <>
                <h2 style={{ marginTop: 0, fontSize: '28px', color: '#0f172a' }}>{selectedFolder ? folders.find(f => f.id === selectedFolder)?.name : 'General'}</h2>
                {error && <div style={{ backgroundColor: '#fff1f0', padding: '10px', borderRadius: '10px', color: '#cf1322', marginBottom: '15px', fontSize: '14px' }}>{error}</div>}
                <div style={{ backgroundColor: '#fffbe6', padding: '10px', borderRadius: '10px', color: '#856404', marginBottom: '15px', fontSize: '12px' }}>
                  ⚠️ <strong>Limit:</strong> 50MB per file.
                </div>
                <form onSubmit={handleNoteSubmit}>
                  <input style={styles.input} value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder="Add a research note..." />
                  <input type="file" id="fileInput" style={{ fontSize: '12px', marginBottom: '15px', display: 'block', color: '#64748b' }} />
                  <button type="submit" disabled={uploading} style={{ width: '100%', padding: '16px', borderRadius: '14px', border: 'none', background: editingId ? '#10b981' : '#1e293b', color: '#fff', fontWeight: 'bold', cursor: 'pointer' }}>
                    {uploading ? 'Uploading...' : editingId ? 'Update Entry' : 'Save Entry'}
                  </button>
                </form>
                <div style={{ marginTop: '30px', maxHeight: '350px', overflowY: 'auto', paddingRight: '10px' }}>
                  {notes.length === 0 && <p style={{ color: '#94a3b8', textAlign: 'center' }}>No notes in this subject yet.</p>}
                  {notes.map(n => (
                    <div key={n.id} style={{ padding: '15px 0', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ flex: 1 }}>
                        <p style={{ margin: '0 0 5px 0', fontWeight: '600', color: '#334155' }}>{n.content}</p>
                        {n.file_url && <a href={n.file_url} target="_blank" rel="noreferrer" style={{ fontSize: '12px', color: '#2563eb', fontWeight: 'bold', textDecoration: 'none' }}>📎 View File</a>}
                      </div>
                      <div style={{ marginLeft: '15px' }}>
                        <button onClick={() => {setEditingId(n.id); setNewNote(n.content);}} style={{ background: 'none', border: 'none', color: '#6366f1', cursor: 'pointer', marginRight: '10px', fontSize: '13px', fontWeight: '600' }}>Edit</button>
                        <button onClick={() => deleteNote(n.id)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>Delete</button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div>
                <h2 style={{ marginTop: 0, color: '#1e293b', fontSize: '28px', fontWeight: '800' }}>Project Journey</h2>
                <p style={{ lineHeight: '1.7', color: '#475569' }}>
                  The <strong>Student Hub</strong> is a full-stack academic workspace featuring GPU-accelerated 3D shaders and kinetic spring animations.
                </p>
                <div style={{ background: '#f8fafc', padding: '20px', borderRadius: '20px', marginTop: '20px' }}>
                  <h3 style={{ margin: '0 0 10px 0', fontSize: '16px', color: '#2563eb' }}>Technical Core:</h3>
                  <ul style={{ fontSize: '14px', color: '#64748b', paddingLeft: '20px', lineHeight: '1.8' }}>
                    <li><strong>3D WebGL:</strong> Rendered via Three.js for immersive ambiance.</li>
                    <li><strong>Spring Physics:</strong> 3D Page-flip transitions using Framer Motion.</li>
                    <li><strong>Relational DB:</strong> Secure PostgreSQL schema with user-isolated storage.</li>
                  </ul>
                </div>
                <p style={{ marginTop: '20px', fontSize: '12px', color: '#94a3b8', fontStyle: 'italic' }}>Developed by Abdul Muqeet Ayaz Syed | 2026</p>
                <button onClick={() => setView('dashboard')} style={{ marginTop: '20px', color: '#2563eb', border: 'none', background: 'none', fontWeight: 'bold', cursor: 'pointer' }}>← Back to Dashboard</button>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}