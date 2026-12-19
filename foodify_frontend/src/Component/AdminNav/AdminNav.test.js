import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminNav from './AdminNav';

test('admin navigation exposes its menu links and labels unfinished sections', async () => {
  localStorage.setItem('access_token', 'admin-token');
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ user: { name: 'Foodify Admin' } }) });
  render(<MemoryRouter><AdminNav /></MemoryRouter>);
  const menu = screen.getByRole('button', { name: 'Menu' });
  expect(menu).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(menu);
  expect(menu).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('link', { name: 'Home Menu' })).toHaveAttribute('href', '/adminmenu');
  expect(screen.getAllByText('Payments · coming soon')).toHaveLength(2);
  expect(await screen.findByText('Foodify Admin')).toBeInTheDocument();
});
