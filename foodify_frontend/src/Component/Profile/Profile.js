import { API_BASE_URL } from '../../apiBase';
import React, { useState, useEffect } from 'react';
import './Profile.css';
import Location from './Location';

const Profile = () => {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState(false);
  const [savedProfile, setSavedProfile] = useState(null);
  const [userData, setUserData] = useState({
    id: null,
    email: '',
    name: '',
    phone_number: '',
    address: '',
    country: '',
    state: '',
    city: '',
    pincode: ''
  });

  useEffect(() => {
    const fetchData = async () => {
      try {
        const accessToken = localStorage.getItem('access_token');
        if (!accessToken) {
          throw new Error('Access token not found');
        }
        
        const response = await fetch(`${API_BASE_URL}/api/user/Profile/`, {
          headers: {
            Authorization: `Bearer ${accessToken}`
          }
        });
  
        if (!response.ok) {
          throw new Error('Failed to fetch user data');
        }
  
        const profile = await response.json();
        const user = profile.user || profile;
        const address = profile.address || {};
        const loaded = { ...user, ...address };
        setUserData(loaded);
        setSavedProfile(loaded);
      } catch (error) {
        setFeedback(error.message || 'Unable to load profile. Please try again.');
        setFeedbackError(true);
      }
    };
  
    fetchData();
  }, []);
  
  const { name, email, phone_number } = userData;

  const saveProfile = async () => {
    setSaving(true);
    setFeedback("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/user/Profile/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('access_token')}` },
        body: JSON.stringify({ name: userData.name, phone_number: userData.phone_number }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(Object.values(result).flat().join(' ') || 'Unable to save profile.');
      setUserData((current) => ({ ...current, ...result }));
      setSavedProfile((current) => ({ ...current, ...result }));
      setEditing(false);
      setFeedback('Profile updated successfully.');
      setFeedbackError(false);
    } catch (error) {
      setFeedback(error.message);
      setFeedbackError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='profile_back'>
      <div className='profile'>
        <h1>Hello, {name}</h1>
        {feedback && <p role={feedbackError ? 'alert' : 'status'} className={feedbackError ? 'profile_feedback error' : 'profile_feedback'}>{feedback}</p>}
        <div className='p_box'>
          <label htmlFor='profile-email'>Email</label>
          <input id='profile-email' type='email' value={email || ''} disabled />

          <label htmlFor='profile-name'>Name</label>
          <input id='profile-name' type='text' value={name || ''} disabled={!editing} onChange={(event) => setUserData({ ...userData, name: event.target.value })} />

          <label htmlFor='profile-phone'>Phone</label>
          <input id='profile-phone' type='tel' value={phone_number || ''} disabled={!editing} onChange={(event) => setUserData({ ...userData, phone_number: event.target.value })} />

        </div>
        <div className='profile_actions'>
          {editing ? <><button type='button' onClick={saveProfile} disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button><button type='button' onClick={() => { if (savedProfile) setUserData(savedProfile); setEditing(false); setFeedback('Changes discarded.'); setFeedbackError(false); }} disabled={saving}>Cancel</button></> : <button type='button' onClick={() => { setFeedback(''); setEditing(true); }}>Edit profile</button>}
          <p>Your email is read-only. Manage delivery addresses below.</p>
        </div>
        <Location />
      </div>
    </div>
  );
};

export default Profile;

