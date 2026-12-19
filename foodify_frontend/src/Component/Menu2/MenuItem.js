import React from 'react';
import './Menu2.css';
import MenuImage from './MenuImage';

const MenuItem = ({ menu, onClick, selected }) => {
  const discount = parseFloat(menu.Discount); // Convert discount to a number
  const formattedDiscount = discount % 1 === 0 ? discount.toFixed(0) : discount; // Format discount accordingly

  return (
    <button type="button" className={`menu-item ${selected ? 'selected' : ''}`} onClick={onClick} aria-pressed={selected} aria-label={`View ${menu.foodname}`}>
      <div className="menu_box">
        <div className="menu_card">
          <MenuImage image={menu.image} aria-hidden="true" />
          <p>&nbsp; {menu.foodname} &nbsp; <span>{`${formattedDiscount}% Off`}</span></p>
          {menu.IsAvailable === false && <span className="menu_sold_out">Sold out</span>}
        </div>
      </div>
    </button>
  );
};

export default MenuItem;
