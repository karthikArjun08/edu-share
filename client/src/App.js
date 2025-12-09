import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API = 'http://localhost:4000';

function App(){
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [auth, setAuth] = useState({ name:'', email:'', password:'' });
  const [form, setForm] = useState({ title:'', description:'', subject:'', chapter:'', file_type:'assignment' });
  const [file, setFile] = useState(null);
  const [files, setFiles] = useState([]);

  useEffect(()=> { fetchFiles(); }, []);

  async function fetchFiles(){
    try {
      const res = await axios.get(API + '/api/files');
      setFiles(res.data.files || []);
    } catch(e){ console.error(e); }
  }

  async function signup(){
    try {
      const res = await axios.post(API + '/api/auth/signup', { name: auth.name, email: auth.email, password: auth.password });
      localStorage.setItem('token', res.data.token);
      setToken(res.data.token);
      alert('Signed up!');
    } catch(e){ alert(e.response?.data?.error || 'Error during signup'); }
  }

  async function login(){
    try {
      const res = await axios.post(API + '/api/auth/login', { email: auth.email, password: auth.password });
      localStorage.setItem('token', res.data.token);
      setToken(res.data.token);
      alert('Logged in!');
    } catch(e){ alert(e.response?.data?.error || 'Error during login'); }
  }

  async function upload(e){
    e.preventDefault();
    if (!file) return alert('Pick a file');

    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', form.title);
    fd.append('description', form.description);
    fd.append('subject', form.subject);
    fd.append('chapter', form.chapter);
    fd.append('file_type', form.file_type);

    try {
      await axios.post(API + '/api/files', fd, {
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'multipart/form-data' }
      });
      alert('Uploaded!');
      setForm({ title:'', description:'', subject:'', chapter:'', file_type:'assignment' });
      setFile(null);
      fetchFiles();
    } catch(err){
      alert(err.response?.data?.error || 'Upload error');
    }
  }

  return (
    <div style={{ maxWidth:900, margin:'20px auto', padding:12 }}>
      <h1>EduShare — Prototype UI</h1>

      <section style={{ padding:12, border:'1px solid #ddd', marginBottom:12 }}>
        <h3>Auth</h3>
        <input placeholder="Name" value={auth.name} onChange={e=>setAuth({...auth,name:e.target.value})} /> <br/>
        <input placeholder="Email" value={auth.email} onChange={e=>setAuth({...auth,email:e.target.value})} /> <br/>
        <input placeholder="Password" type="password" value={auth.password} onChange={e=>setAuth({...auth,password:e.target.value})} /> <br/>
        <button onClick={signup}>Sign up</button>{' '}
        <button onClick={login}>Log in</button>
        <div style={{ marginTop:8 }}>{token ? '✅ Logged in' : 'Not logged in'}</div>
      </section>

      <form onSubmit={upload} style={{ padding:12, border:'1px solid #ddd', marginBottom:12 }}>
        <h3>Upload a file</h3>
        <input placeholder="Title" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} required/> <br/>
        <textarea placeholder="Description" value={form.description} onChange={e=>setForm({...form,description:e.target.value})} /><br/>
        <input placeholder="Subject" value={form.subject} onChange={e=>setForm({...form,subject:e.target.value})} required/> <br/>
        <input placeholder="Chapter" value={form.chapter} onChange={e=>setForm({...form,chapter:e.target.value})} /> <br/>
        <select value={form.file_type} onChange={e=>setForm({...form,file_type:e.target.value})}>
          <option value="assignment">Assignment</option>
          <option value="tutorial">Tutorial</option>
          <option value="capstone">Capstone</option>
          <option value="report">Report</option>
          <option value="ppt">PPT</option>
          <option value="concept_map">Concept Map</option>
        </select><br/>
        <input type="file" onChange={e=>setFile(e.target.files[0])} required/><br/>
        <button type="submit">Upload</button>
      </form>

      <section style={{ padding:12, border:'1px solid #ddd' }}>
        <h3>Files</h3>
        {files.length === 0 && <div>No files yet</div>}
        {files.map(f=>(
          <div key={f.id} style={{ marginBottom:10, borderBottom:'1px solid #eee', paddingBottom:6 }}>
            <strong>{f.title}</strong> — {f.subject}{f.chapter ? ` / ${f.chapter}`: ''} — by {f.owner_name || 'Unknown'} <br/>
            <a href={`${API}/uploads/${f.filename}`} target="_blank" rel="noreferrer">Download / View</a>
          </div>
        ))}
      </section>
    </div>
  );
}

export default App;
