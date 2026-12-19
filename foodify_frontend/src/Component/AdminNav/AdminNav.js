import { API_BASE_URL } from '../../apiBase';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import './AdminNav.css';

const AdminIcon = ({ name }) => {
  const shapes = {
    laptop: <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M2 20h20M8 17l-1 3m9-3 1 3" /></>,
    dashboard: <><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="11" width="7" height="10" rx="1" /><rect x="3" y="14" width="8" height="7" rx="1" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    chevron: <><path d="m6 9 6 6 6-6" /></>,
    order: <><rect x="2.5" y="5" width="19" height="14" rx="2" /><path d="M3 9h18M7 15h4" /></>,
    chart: <><path d="M4 20V10m5 10V4m5 16v-7m5 7V7M2 20h20" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.8 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.8-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.8-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.8 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" transform="translate(-1 -1)" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    logout: <><path d="M10 17l5-5-5-5m5 5H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
  };
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{shapes[name]}</svg>;
};

const AdminNav = () => {
  const [isMenuOpen, setMenuOpen] = useState(false);
  const [isMenuOpen1, setMenuOpen1] = useState(false);
  const [adminName, setAdminName] = useState('Administrator');
  const navigate = useNavigate(); 

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) return;
    fetch(`${API_BASE_URL}/api/user/Profile/`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => response.ok ? response.json() : null)
      .then((profile) => { if (profile?.user?.name) setAdminName(profile.user.name); })
      .catch(() => {});
  }, []);

  const onsidebarclick = () => setMenuOpen((current) => !current);
  const onsidebarclick1 = () => setMenuOpen1((current) => !current);
  const onlogout=async()=>{
       const accessToken = localStorage.getItem("access_token");
       const refreshToken = localStorage.getItem("refresh_token");
       if (accessToken && refreshToken) {
         try {
           await fetch(`${API_BASE_URL}/api/user/logout/`, {
             method: "POST",
             headers: {
               "Content-Type": "application/json",
               Authorization: `Bearer ${accessToken}`,
             },
             body: JSON.stringify({ refresh_token: refreshToken }),
           });
         } catch (error) {
           console.error("Server logout failed:", error);
         }
       }
       localStorage.removeItem("access_token");
       localStorage.removeItem("refresh_token");
       localStorage.removeItem("checkout_order_id");
       localStorage.removeItem("checkout_order");
       localStorage.removeItem("checkout_idempotency_key");
       navigate('/login');
       window.location.reload();
  }
  return (
    <>
     <div className={`sidebar ${isMenuOpen ? 'showMenu' : 'close'}`}>
      <div className="logo-details">
        <i className="admin-nav-icon"><AdminIcon name="laptop" /></i>
        <span className="logo_name">Admin</span>
      </div>
      <nav className='Navlinks' aria-label="Administrator navigation">
      <ul className="nav-links">

        <li>
          <Link to="/dashboard">
            <i className="admin-nav-icon"><AdminIcon name="dashboard" /></i>
            <span className="link_name">Dashboard</span>
          </Link>
          <ul className="sub-menu blank">
            <li><Link className="link_name" to="/dashboard">Home</Link></li>
          </ul>
        </li>

        <li className={`${isMenuOpen1 ? 'showMenu' : ''}`}>
          <div className="icon-link">
            <button type="button" className="nav_group_toggle" aria-expanded={isMenuOpen1} onClick={onsidebarclick1}>
              <i className="admin-nav-icon"><AdminIcon name="menu" /></i>
              <span className="link_name">Menu</span>
              <i className="admin-nav-icon arrow"><AdminIcon name="chevron" /></i>
            </button>
          </div>

          <ul className="sub-menu">
            <li><span className="link_name">Menu</span></li>
            <li><Link to="/adminmenu">Home Menu</Link></li>
            <li><Link to="/adminmenuitem">Food Items</Link></li>
          </ul>
        </li>

        <li>
          <Link to="/adminorder">
            <i className="admin-nav-icon"><AdminIcon name="order" /></i>
            <span className="link_name">Order</span>
          </Link>
          <ul className="sub-menu blank">
            <li><Link className="link_name" to="/adminorder">Order</Link></li>
          </ul>
        </li>

        <li className="nav_unavailable">
          <span>
            <i className="admin-nav-icon"><AdminIcon name="order" /></i>
            <span className="link_name">Payments · coming soon</span>
          </span>
          <ul className="sub-menu blank">
            <li><span className="link_name">Payments · coming soon</span></li>
          </ul>
        </li>

        <li className="nav_unavailable">
          <span>
            <i className="admin-nav-icon"><AdminIcon name="chart" /></i>
            <span className="link_name">Reviews · coming soon</span>
          </span>
          <ul className="sub-menu blank">
            <li><span className="link_name">Reviews · coming soon</span></li>
          </ul>
        </li>
        
        <li className="nav_unavailable">
          <span>
            <i className="admin-nav-icon"><AdminIcon name="settings" /></i>
            <span className="link_name">Settings · coming soon</span>
          </span>
          <ul className="sub-menu blank">
            <li><span className="link_name">Settings · coming soon</span></li>
          </ul>
        </li>

        <li>
          <div className="profile-details">
            <div className="profile-content">
              <AdminIcon name="user" />
            </div>
            <div className="name-job">
              <div className="profile_name">{adminName}</div>
            </div>
            <button type="button" className="admin_logout" onClick={onlogout} aria-label="Log out"><i className="admin-nav-icon"><AdminIcon name="logout" /></i></button>
          </div>
        </li>

      </ul>
      </nav>
    </div>
    <section className="home-section">
      <div className="home-content">
        <button type="button" className="admin_menu_toggle" onClick={onsidebarclick} aria-expanded={isMenuOpen} aria-label="Toggle admin navigation"><i className="admin-menu-icon"><AdminIcon name="menu" /></i></button>
        <span className="text">Foodify</span>
      </div>
    </section>
    </>
  );
}

export default AdminNav;
