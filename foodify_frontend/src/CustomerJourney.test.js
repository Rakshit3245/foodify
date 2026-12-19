import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Navbar from './Component/Navbar/Navbar';
import Food2 from './Component/Food/Food2';
import Cart from './Component/Cart/Cart';
import Payment from './Component/Payment/Payment';
import Order from './Component/Order/Order';
import Location from './Component/Profile/Location';
import Profile from './Component/Profile/Profile';

jest.mock('react-toastify', () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));

const reply = (data, ok = true) => Promise.resolve({ ok, json: async () => data });
const catalog = [
  { MenuID: 1, CategoryName: 'Gujarati Dishes', foodname: 'QA Dhokla', Description: 'Fresh', Price: '100.00', Discount: '10.00', SalePrice: 90, image: null },
  { MenuID: 2, CategoryName: 'Gujarati Dishes', foodname: 'QA Thali', Description: 'Meal', Price: '200.00', Discount: '25.00', SalePrice: 150, image: null },
];

beforeEach(() => { localStorage.clear(); global.fetch = jest.fn(); });
afterEach(() => { jest.restoreAllMocks(); });

test('customer navigates food -> two-item cart -> COD payment -> order history -> logout', async () => {
  localStorage.setItem('access_token', 'qa-token');
  localStorage.setItem('refresh_token', 'qa-refresh');
  let rows = [];
  let order;
  global.fetch.mockImplementation((url, options = {}) => {
    const path = new URL(url).pathname;
    const body = options.body ? JSON.parse(options.body) : {};
    if (path === '/food/checkout-config/') return reply({ shipping_charge: '30.00', gst_rate: '18.00' });
    if (path === '/api/user/addresses/') return reply([{ id: 7, address: '1 QA Street', city: 'Ahmedabad', state: 'Gujarat', pincode: '380001' }]);
    if (path === '/api/user/logout/') return reply({});
    if (path === '/food/menu/') return reply(catalog);
    if (path.startsWith('/food/menu/')) return reply(catalog.find(item => item.MenuID === Number(path.split('/')[3])));
    if (path === '/food/carts/' && options.method === 'POST') {
      const item = catalog.find(item => item.MenuID === body.Menu);
      const row = { CartID: body.Menu, Menu: body.Menu, Quantity: body.Quantity, Cart_Total: String(item.SalePrice * body.Quantity) };
      rows.push(row);
      return reply(row);
    }
    if (path === '/food/carts/') return reply(rows.map(row => ({ ...row })));
    if (path.startsWith('/food/carts/') && options.method === 'PUT') {
      const row = rows.find(row => row.CartID === Number(path.split('/')[3]));
      row.Quantity = body.Quantity;
      row.Cart_Total = String(catalog.find(item => item.MenuID === row.Menu).SalePrice * row.Quantity);
      return reply(row);
    }
    if (path === '/food/create_order/') {
      expect(body.address_id).toBe(7);
      expect(options.headers['Idempotency-Key']).toBeTruthy();
      order = { OrderID: 42, Subtotal: '330.00', DiscountAmount: '70.00', ShippingCharge: '30.00', GST_rate: '18.00', GST_amount: '59.40', Total: '419.40', FoodName: 'QA Dhokla, QA Thali', FoodQuantity: 3, items: [{ OrderItemID: 1, FoodName: 'QA Dhokla', Quantity: 2, LineTotal: '180.00' }, { OrderItemID: 2, FoodName: 'QA Thali', Quantity: 1, LineTotal: '150.00' }], delivery_address: { address: '1 QA Street', city: 'Ahmedabad', pincode: '380001' }, OrderStatus: 'Pending' };
      return reply(order);
    }
    if (path === '/food/payments/') { rows = []; return reply({ order_id: 42, payment_id: 1 }); }
    if (path === '/food/orders/') return reply(order ? [order] : []);
    throw new Error(`Unexpected API request: ${path}`);
  });

  render(<MemoryRouter initialEntries={['/food2']}><Navbar /><Routes>
    <Route path='/food2' element={<Food2 />} />
    <Route path='/cart' element={<Cart />} />
    <Route path='/payment' element={<Payment />} />
    <Route path='/order' element={<Order />} />
    <Route path='/login' element={<h1>Signed out</h1>} />
  </Routes></MemoryRouter>);
  await screen.findByRole('heading', { name: 'QA Dhokla' });
  fireEvent.click(within(screen.getByRole('heading', { name: 'QA Dhokla' }).closest('.Item_card')).getByRole('button', { name: 'Add' }));
  await screen.findByRole('heading', { name: 'Your Cart Items' });
  fireEvent.click(screen.getByRole('button', { name: 'Increase QA Dhokla quantity' }));
  await waitFor(() => expect(rows[0].Quantity).toBe(2));
  await waitFor(() => expect(screen.getAllByText('180.00 Rs').length).toBeGreaterThan(0));
  fireEvent.click(screen.getByRole('link', { name: 'Food', exact: true }));
  await screen.findByRole('heading', { name: 'QA Thali' });
  fireEvent.click(within(screen.getByRole('heading', { name: 'QA Thali' }).closest('.Item_card')).getByRole('button', { name: 'Add' }));
  await screen.findByRole('heading', { name: 'Your Cart Items' });
  await screen.findByText('419.40 Rs');
  expect(screen.getByText('330.00 Rs')).toBeInTheDocument();
  expect(screen.getByText('59.40 Rs')).toBeInTheDocument();
  expect(screen.getByText(/1 QA Street/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Checkout' }));
  await screen.findByRole('heading', { name: 'Order total' });
  expect(localStorage.getItem('checkout_order_id')).toBe('42');
  expect(screen.getByText('419.40 Rs')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByRole('heading', { name: 'Order #42' });
  expect(screen.getByText('QA Dhokla × 2')).toBeInTheDocument();
  expect(screen.getByText('QA Thali × 1')).toBeInTheDocument();
  expect(screen.getByText('₹419.40')).toBeInTheDocument();
  expect(rows).toHaveLength(0);
  expect(localStorage.getItem('checkout_order_id')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Profile' }));
  fireEvent.click(await screen.findByText('Logout'));
  await screen.findByRole('heading', { name: 'Signed out' });
  expect(localStorage.getItem('access_token')).toBeNull();
  expect(localStorage.getItem('refresh_token')).toBeNull();
});

test('mobile navigation toggle exposes links and closes after navigation', async () => {
  render(<MemoryRouter><Navbar /><Routes><Route path='/' element={<div />} /><Route path='/food2' element={<h1>Food route</h1>} /></Routes></MemoryRouter>);
  const toggle = screen.getByRole('button', { name: 'Toggle navigation' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(screen.getByRole('link', { name: 'Food', exact: true }));
  await screen.findByText('Food route');
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('logged-out order page shows sign-in and does not request private data', () => {
  render(<Order />);
  expect(screen.getByText('Sign in to view your orders')).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();
});

test('current, delivered and cancelled orders appear in the correct sections', async () => {
  localStorage.setItem('access_token', 'qa-token');
  global.fetch.mockImplementation(() => reply([
    { OrderID: 1, OrderStatus: 'Pending', Total: '100.00' },
    { OrderID: 2, OrderStatus: 'Delivered', Total: '200.00' },
    { OrderID: 3, OrderStatus: 'Cancelled', Total: '300.00' },
  ]));
  render(<Order />);
  await screen.findByText('Order #1');
  expect(within(screen.getByText('Current Orders').closest('section')).getByText('Order #1')).toBeInTheDocument();
  const past = within(screen.getByText('Past Orders').closest('section'));
  expect(past.getByText('Order #2')).toBeInTheDocument();
  expect(past.getByText('Order #3')).toBeInTheDocument();
});

test('order API failure offers a working retry', async () => {
  localStorage.setItem('access_token', 'qa-token');
  global.fetch.mockResolvedValueOnce({ ok: false }).mockImplementation(() => reply([]));
  render(<Order />);
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  expect(screen.getByText('No current orders')).toBeInTheDocument();
});

test('payment errors remain visible and do not discard checkout state', async () => {
  localStorage.setItem('access_token', 'qa-token');
  localStorage.setItem('checkout_order_id', '42');
  global.fetch.mockImplementation(() => reply({ error: 'Stripe is not configured on the server' }, false));
  render(<MemoryRouter><Payment /></MemoryRouter>);
  fireEvent.click(screen.getByLabelText('Online Stripe'));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Stripe is not configured');
  expect(localStorage.getItem('checkout_order_id')).toBe('42');
  expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
});

test('payment without login redirects to login before making a request', async () => {
  render(<MemoryRouter initialEntries={['/payment']}><Routes>
    <Route path='/payment' element={<Payment />} />
    <Route path='/login' element={<h1>Login required</h1>} />
  </Routes></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByText('Login required');
  expect(global.fetch).not.toHaveBeenCalled();
});

test('payment without a checkout order redirects to cart', async () => {
  localStorage.setItem('access_token', 'qa-token');
  render(<MemoryRouter initialEntries={['/payment']}><Routes>
    <Route path='/payment' element={<Payment />} />
    <Route path='/cart' element={<h1>Cart route</h1>} />
  </Routes></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByText('Cart route');
  expect(global.fetch).not.toHaveBeenCalled();
});

test('address form adds, selects, updates and deletes a saved location', async () => {
  localStorage.setItem('access_token', 'qa-token');
  let address;
  global.fetch.mockImplementation((url, options = {}) => {
    if (options.method === 'POST') { address = { id: 1, ...JSON.parse(options.body) }; return reply(address); }
    if (options.method === 'PUT') { address = { id: 1, ...JSON.parse(options.body) }; return reply(address); }
    if (options.method === 'DELETE') return Promise.resolve({ ok: true });
    return reply([]);
  });
  const { container } = render(<Location />);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
  const values = { address: '1 QA Street', country: 'India', state: 'Gujarat', city: 'Ahmedabad', pincode: '380001' };
  for (const [name, value] of Object.entries(values)) fireEvent.change(container.querySelector(`[name="${name}"]`), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Add Location' }));
  fireEvent.click(await screen.findByRole('radio'));
  expect(within(container.querySelector('.location_list')).getByText('1 QA Street')).toBeInTheDocument();
  fireEvent.change(container.querySelector('[name="address"]'), { target: { value: '2 QA Street' } });
  fireEvent.click(screen.getByRole('button', { name: 'Update' }));
  await waitFor(() => expect(within(container.querySelector('.location_list')).getByText('2 QA Street')).toBeInTheDocument());
  fireEvent.click(container.querySelector('.address button'));
  await waitFor(() => expect(within(container.querySelector('.location_list')).queryByText('2 QA Street')).not.toBeInTheDocument());
});

test('profile displays identity and manages saved addresses in one section', async () => {
  localStorage.setItem('access_token', 'qa-token');
  global.fetch.mockImplementation(url => url.includes('/Profile/') ? reply({ user: { name: 'Customer QA', email: 'qa@example.com', phone_number: '9000010101' } }) : reply([{ id: 1, address: '1 QA Street', country: 'India', state: 'Gujarat', city: 'Ahmedabad', pincode: '380001' }]));
  render(<Profile />);
  await screen.findByText('Hello, Customer QA');
  expect(screen.getByDisplayValue('qa@example.com')).toBeDisabled();
  expect(screen.getByRole('heading', { name: 'Delivery addresses' })).toBeInTheDocument();
  expect(await screen.findByRole('radio', { name: 'Select delivery address: 1 QA Street, Ahmedabad 380001' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Delete delivery address: 1 QA Street' })).toBeInTheDocument();
  expect(document.getElementById('profile-address')).toBeNull();
});
