import { API_BASE_URL } from '../../apiBase';
import React, { useState, useEffect } from 'react';
import MenuItem from './MenuItem';
import './Menu2.css';
import { toast } from "react-toastify";
import { useNavigate } from 'react-router-dom';
import FavoriteButton from '../Favourite/FavoriteButton';
import MenuImage from './MenuImage';



const Menu2 = () => {
  const navigate = useNavigate();
  const [selectedMenu, setSelectedMenu] = useState(null);
  const [menuData, setMenuData] = useState([]);

  useEffect(() => {
    fetchMenuData();
  }, []);

  const fetchMenuData = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/food/menu/`);
      if (!response.ok) {
        throw new Error('Failed to fetch menu data');
      }
      const data = await response.json();
      // Home displays the real menu returned by the API. There is no special
      // "Home" category in the current database.
      setMenuData(data);
    } catch (error) {
      console.error('Error fetching menu data:', error);
    }
  };

  const addToCart = async () => {
    if (selectedMenu !== null) {
      if (menuData[selectedMenu].IsAvailable === false) return;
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
            Menu: menuData[selectedMenu].MenuID
          })
        });

        if (!response.ok) {
          toast.error('Failed to add item to cart');
          throw new Error('Failed to add item to cart');
        }
        // Handle success (e.g., show a success message)
        toast.success(menuData[selectedMenu].foodname + " added to cart");

        console.log('Item added to cart successfully');
        navigate('/cart');

      } catch (error) {
        console.error('Error adding item to cart:', error);
        // Handle error (e.g., show an error message)
      }
    }
  };
  
  const handleMenuClick = (index) => {
    setSelectedMenu(index);
  };

  const closeMenuDetails = () => {
    setSelectedMenu(null);
  };

  return (
    <>
      <div className="menu-container">
        {menuData.map((menu, index) => (
          <MenuItem
            key={index}
            menu={menu}
            onClick={() => handleMenuClick(index)}
            selected={selectedMenu === index}
          />
        ))}
      </div>

      {selectedMenu !== null && (
        <div className="menu-details-container">
          <div className="menu-details">
            <MenuImage image={menuData[selectedMenu].image} alt={menuData[selectedMenu].foodname} />
            <div>
              <h1>{menuData[selectedMenu].foodname}</h1>
              <p>{`${Number.isNaN(parseFloat(menuData[selectedMenu].Discount)) ? menuData[selectedMenu].Discount : parseFloat(menuData[selectedMenu].Discount).toFixed(0)}% Off`}</p>
              <p>{menuData[selectedMenu].Description}</p>
              <p>{`${menuData[selectedMenu].Price} Rs`}</p>
              {menuData[selectedMenu].IsAvailable === false && <p className="menu_sold_out" role="status">Sold out</p>}

              <button onClick={addToCart} disabled={menuData[selectedMenu].IsAvailable === false}>ADD</button>
              <FavoriteButton menuId={menuData[selectedMenu].MenuID} />
              <br></br>
              <br></br>
              <button onClick={closeMenuDetails}>Close</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Menu2;
