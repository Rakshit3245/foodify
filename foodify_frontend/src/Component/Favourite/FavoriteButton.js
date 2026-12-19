import { API_BASE_URL } from '../../apiBase';
import React, { useState } from "react";
import { toast } from "react-toastify";

const FavoriteButton = ({ menuId, onSaved }) => {
  const [saved, setSaved] = useState(() => {
    try { return JSON.parse(localStorage.getItem('foodify_favorite_ids') || '[]').includes(menuId); } catch { return false; }
  });
  const [loading, setLoading] = useState(false);
  const save = async (event) => {
    event.stopPropagation();
    const token = localStorage.getItem("access_token");
    if (!token) { toast.info("Sign in to save favorites."); return; }
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/food/favorites/`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ menu_id: menuId }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to save this favorite");
      setSaved(true);
      try {
        const ids = JSON.parse(localStorage.getItem('foodify_favorite_ids') || '[]');
        localStorage.setItem('foodify_favorite_ids', JSON.stringify(Array.from(new Set([...ids, menuId]))));
      } catch { localStorage.setItem('foodify_favorite_ids', JSON.stringify([menuId])); }
      onSaved?.();
      toast.success("Added to favorites");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };
  return <button type="button" className="favorite_save" onClick={save} disabled={saved || loading}>{saved ? "Saved to favorites" : loading ? "Saving…" : "♡ Save favorite"}</button>;
};

export default FavoriteButton;
