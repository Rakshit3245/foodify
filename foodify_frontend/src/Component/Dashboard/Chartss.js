import React from 'react';
import SalesChart from './SalesChart';

const Chartss = ({ orders = [] }) => {
  const salesData = orders.reduce((result, order) => {
    const date = order.OrderPlaceDateTime ? new Date(order.OrderPlaceDateTime) : new Date();
    const label = date.toLocaleString('en-US', { month: 'short' });
    const index = result.labels.indexOf(label);
    if (index === -1) {
      result.labels.push(label);
      result.sales.push(Number(order.Total || 0));
    } else {
      result.sales[index] += Number(order.Total || 0);
    }
    return result;
  }, { labels: [], sales: [] });

  return (
    <div>
      <h1>Sales Dashboard</h1>
      <SalesChart data={salesData} />
    </div>
  );
};

export default Chartss;
