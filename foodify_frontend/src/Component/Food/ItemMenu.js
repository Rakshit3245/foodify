import { API_BASE_URL } from '../../apiBase';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import './Items.css';
import { toast } from "react-toastify";
import FavoriteButton from "../Favourite/FavoriteButton";
import MenuImage from '../Menu2/MenuImage';


const ItemMenu = ({ items }) => {
  const navigate = useNavigate();

  const addToCart = async () => {
    if (items.IsAvailable === false) return;
    const accessToken = localStorage.getItem('access_token');
    if (!accessToken) {
      toast.info('Please login before adding items to your cart');
      navigate('/login');
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/food/carts/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          Quantity: 1,
          Cart_Total: "0",
          Menu: items.MenuID
        })
      });

      if (!response.ok) {
        throw new Error('Failed to add item to cart');
      }
      // Handle success (e.g., show a success message)
      toast.success(items.foodname +  " added to cart successfully");
      console.log('Item added to cart successfully');
      navigate('/cart');
    } catch (error) {
      toast.error("Failed to add item to cart");
      console.error('Error adding item to cart:', error);
      // Handle error (e.g., show an error message)
    }
  };

  return (
    <div className="Item_card">
      <div className="Item_img">
        <MenuImage image={items.image} aria-hidden="true" />
      </div>
      <div className="Item_detail">
        <h2>{items.foodname}</h2>
        <p className="item-description">{items.Description}</p>
        {items.IsAvailable === false && <p className="menu_sold_out" role="status">Sold out</p>}
        <p className="item-price">{items.Price} RS</p>
        <button onClick={addToCart} disabled={items.IsAvailable === false}>Add</button>
        <FavoriteButton menuId={items.MenuID} />
      </div>
    </div>
  );
}

export default ItemMenu;
