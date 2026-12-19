import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ItemMenu from './ItemMenu';

test('redirects to login instead of calling the cart API when logged out', () => {
  localStorage.removeItem('access_token');
  global.fetch = jest.fn();
  render(<MemoryRouter><ItemMenu items={{ MenuID: 1, foodname: 'Dhokla', Description: 'Fresh', Price: '100', image: null }} /></MemoryRouter>);

  fireEvent.click(screen.getByRole('button', { name: 'Add' }));
  expect(global.fetch).not.toHaveBeenCalled();
});

test('shows sold-out state and disables cart purchase', () => {
  global.fetch = jest.fn();
  render(<MemoryRouter><ItemMenu items={{ MenuID: 2, foodname: 'Khandvi', Description: 'Fresh', Price: '50', image: null, IsAvailable: false }} /></MemoryRouter>);
  expect(screen.getByRole('status')).toHaveTextContent('Sold out');
  expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
});
