import { API_BASE_URL } from '../../apiBase';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import './Favourite.css';

const API = `${API_BASE_URL}/food/favorites/`;

const Favourite = () => {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const loadFavorites = async () => {
    try {
      const response = await fetch(API, { headers: { Authorization: `Bearer ${localStorage.getItem('access_token')}` } });
      const data = await response.json().catch(() => []);
      if (!response.ok) throw new Error(data.error || 'Unable to load favorites.');
      setItems(data);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { loadFavorites(); }, []);

  const removeFavorite = async (menuId) => {
    try {
      const response = await fetch(`${API}${menuId}/`, { method: 'DELETE', headers: { Authorization: `Bearer ${localStorage.getItem('access_token')}` } });
      if (!response.ok) throw new Error('Unable to remove this favorite.');
      setItems((current) => current.filter((item) => item.MenuID !== menuId));
      try { localStorage.setItem('foodify_favorite_ids', JSON.stringify(JSON.parse(localStorage.getItem('foodify_favorite_ids') || '[]').filter((id) => Number(id) !== menuId))); } catch { localStorage.removeItem('foodify_favorite_ids'); }
    } catch (requestError) { setError(requestError.message); }
  };

  return <main className="favorites_page">
    <header><div><p className="favorites_eyebrow">YOUR FOODIFY ACCOUNT</p><h1>Favorites</h1><p>Keep the meals you want to find again.</p></div><Link to="/food2">Browse menu</Link></header>
    {error && <p role="alert" className="favorites_error">{error} <button type="button" onClick={loadFavorites}>Try again</button></p>}
    {loading ? <p role="status">Loading favorites…</p> : items.length ? <div className="favorites_grid">{items.map((item) => <article key={item.MenuID}>
      <img src={item.image ? `https://res.cloudinary.com/drnj3k06u/${item.image}` : '/Logo.png'} alt={item.foodname} />
      <div><h2>{item.foodname}</h2><p>{item.Description}</p><p>₹{item.SalePrice || item.Price}{item.IsAvailable === false && <span className="favorite_sold_out"> · Sold out</span>}</p>
        <Link to="/food2">View menu</Link><button type="button" onClick={() => removeFavorite(item.MenuID)}>Remove</button></div>
    </article>)}</div> : <div className="order_empty"><h2>No favorites saved yet</h2><p>Save a menu item with “Save favorite” to see it here.</p><Link className="order_browse" to="/food2">Browse menu</Link></div>}
  </main>;
};

export default Favourite;
