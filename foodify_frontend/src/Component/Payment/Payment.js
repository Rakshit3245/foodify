import { API_BASE_URL } from '../../apiBase';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Payment.css';

const Payment = () => {
  const navigate = useNavigate();
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('cod');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [orderSummary] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('checkout_order') || 'null');
    } catch {
      return null;
    }
  });

  const handlePaymentMethodChange = (method) => {
    setSelectedPaymentMethod(method);
  };

  const handleContinue = async () => {
    const accessToken = localStorage.getItem('access_token');
    const orderId = localStorage.getItem('checkout_order_id');
    if (!accessToken) {
      navigate('/login');
      return;
    }
    if (!orderId) {
      navigate('/cart');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/food/payments/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ order_id: orderId, payment_method: selectedPaymentMethod.toUpperCase() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Payment could not be started');
      if (selectedPaymentMethod === 'stripe' && data.checkout_url) {
        window.location.assign(data.checkout_url);
        return;
      }
      localStorage.removeItem('checkout_order_id');
      navigate('/order');
      localStorage.removeItem('checkout_order');
      localStorage.removeItem('checkout_idempotency_key');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className='payment_back'>
      {orderSummary && (
        <div className='payment_summary'>
          <h2>Order total</h2>
          <p>Subtotal after discount <b>{Number(orderSummary.Subtotal || orderSummary.Cart_Total || 0).toFixed(2)} Rs</b></p>
          {Number(orderSummary.DiscountAmount || 0) > 0 && (
            <p>You saved (already included) <b>{Number(orderSummary.DiscountAmount).toFixed(2)} Rs</b></p>
          )}
          <p>Shipping <b>{Number(orderSummary.ShippingCharge || 0).toFixed(2)} Rs</b></p>
          <p>GST ({orderSummary.GST_rate || 18}%) <b>{Number(orderSummary.GST_amount || 0).toFixed(2)} Rs</b></p>
          <p className='payment_total'>Total payable <b>{Number(orderSummary.Total || 0).toFixed(2)} Rs</b></p>
          {orderSummary.delivery_address?.address && <p>Deliver to <b>{orderSummary.delivery_address.address}, {orderSummary.delivery_address.city} {orderSummary.delivery_address.pincode}</b></p>}
        </div>
      )}
      <div className='payment_container' onClick={() => handlePaymentMethodChange('cod')}>
        <input 
          type='radio' 
          id='payment_method_cod'
          name='payment_method'
          className='payment_method'
          checked={selectedPaymentMethod === 'cod'} 
          onChange={() => handlePaymentMethodChange('cod')}
        />
        <label htmlFor='payment_method_cod' >
          Cash On Delivery
        </label>
        <img src="/Payment/Cod.png" alt="Cash on Delivery" />
      </div>
      <div className='payment_container' onClick={() => handlePaymentMethodChange('stripe')}>
        <input 
          type='radio' 
          id='payment_method_stripe'
          name='payment_method'
          className='payment_method'
          checked={selectedPaymentMethod === 'stripe'} 
          onChange={() => handlePaymentMethodChange('stripe')}
        />
        <label htmlFor='payment_method_stripe' >
          Online Stripe
        </label>
        <img src="/Payment/Stripe.png" alt="Stripe" />
      </div>
      {error && <p role='alert'>{error}</p>}
      <button type='button' onClick={handleContinue} disabled={loading}>
        {loading ? 'Processing...' : 'Continue'}
      </button>
    </div>
  );
};

export default Payment;
