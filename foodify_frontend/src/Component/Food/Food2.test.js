import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Food2 from './Food2';

test('loads menu items from the backend and groups them by category', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => [{
      MenuID: 1,
      CategoryName: 'Gujarati',
      foodname: 'Dhokla',
      Description: 'Fresh',
      Price: '100.00',
      Discount: '0',
      image: null,
      }, {
      MenuID: 2, CategoryName: 'Rajasthani Dishes', foodname: 'Dal Baati Churma', Description: 'Traditional', Price: '200.00', Discount: '0', image: null,
      }, {
      MenuID: 3, CategoryName: 'Pizza', foodname: 'Margherita', Description: 'Classic', Price: '300.00', Discount: '0', image: null,
      }, {
      MenuID: 4, CategoryName: 'Cakes', foodname: 'Chocolate Cake', Description: 'Sweet', Price: '150.00', Discount: '0', image: null,
    }],
  });

  render(<MemoryRouter><Food2 /></MemoryRouter>);
  await waitFor(() => expect(screen.getByText('Dhokla')).toBeInTheDocument());
  expect(screen.getByText('Dal Baati Churma')).toBeInTheDocument();
  expect(screen.getByText('Margherita')).toBeInTheDocument();
  expect(screen.getByText('Chocolate Cake')).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledWith('http://127.0.0.1:8000/food/menu/');
});
