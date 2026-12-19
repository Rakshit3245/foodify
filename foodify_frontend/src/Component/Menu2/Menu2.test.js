import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Menu2 from './Menu2';

test('displays menu items returned by the backend on the home page', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => [{
      MenuID: 1,
      CategoryName: 'Gujarati Dishes',
      foodname: 'Dhokla',
      Description: 'Fresh',
      Price: '100.00',
      Discount: '0',
      image: null,
    }],
  });

  render(<MemoryRouter><Menu2 /></MemoryRouter>);
  await waitFor(() => expect(screen.getByText('Dhokla')).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'View Dhokla' }));
  expect(screen.getByRole('heading', { name: 'Dhokla' })).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledWith('http://127.0.0.1:8000/food/menu/');
});
