/** Driver-free Edge DevTools runner for the isolated customer release flow. */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocketPackage from 'ws';

const WebSocket = WebSocketPackage.WebSocket || WebSocketPackage;

const backendRoot = path.resolve('..', 'foodify_backend', 'djangoauthapi');
const python = path.resolve(backendRoot, '..', 'myenv', 'Scripts', 'python.exe');
const frontendUrl = (process.env.FOODIFY_QA_FRONTEND_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');
const port = Number(process.env.FOODIFY_QA_CDP_PORT || 9227);
const edge = process.env.EDGE_BINARY || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const outputDir = path.join(backendRoot, '.qa', 'browser-review', `${stamp}-cdp`);
const profileDir = path.join(outputDir, 'edge-profile');
const viewports = [[390, 844, 'phone'], [768, 1024, 'tablet'], [1440, 1000, 'desktop']];
const identity = randomUUID().replaceAll('-', '');
const email = `qa-${identity}@example.test`;
const phone = String(BigInt(`0x${identity.slice(0, 12)}`) % 10000000000n).padStart(10, '0');
const password = 'Foodify-QA-2026!';
const adminPassword = `Foodify-QA-${identity.slice(0, 12)}!`;
const address = `${identity.slice(0, 8)} QA Street`;
const report = { frontend: frontendUrl, email, viewports: [], screenshots: [], method: `${path.basename(edge)} CDP` };

let edgeProcess;
let socket;
let nextId = 1;
const pending = new Map();

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitFor(test, message, timeoutMs = 25000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const value = await test();
    if (value) return value;
    await delay(150);
  }
  throw new Error(`Timed out: ${message}`);
}

async function openPage() {
  edgeProcess = spawn(edge, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--no-proxy-server', '--no-sandbox', `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`, 'about:blank',
  ], { windowsHide: true, stdio: 'ignore' });
  edgeProcess.on('error', (error) => { report.edgeError = error.message; });

  let version;
  await waitFor(async () => {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) { version = await response.json(); return true; }
    } catch { /* Browser is still starting. */ }
    return false;
  }, 'Edge DevTools endpoint to start', 20000);

  const browser = new WebSocket(version.webSocketDebuggerUrl);
  await once(browser, 'open');
  readCommands(browser);
  const target = await command(browser, 'Target.createTarget', { url: 'about:blank' });
  const targets = await waitFor(async () => {
    const response = await fetch(`http://127.0.0.1:${port}/json/list`);
    const list = await response.json();
    return list.find((item) => item.id === target.targetId && item.type === 'page');
  }, 'new browser tab');
  socket = new WebSocket(targets.webSocketDebuggerUrl);
  await once(socket, 'open');
  readCommands(socket);
  browser.close();
  await command(socket, 'Page.enable');
  await command(socket, 'Runtime.enable');
  await command(socket, 'Network.enable');
  await command(socket, 'Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false,
  });

  const adminEmail = `qa-admin-${identity}@example.test`;
  const code = "import os,django; django.setup(); from account.models import User; user=User.objects.create_user(email=os.environ['FOODIFY_QA_ADMIN_EMAIL'], name='Foodify QA Admin', password=os.environ['FOODIFY_QA_ADMIN_PASSWORD'], phone_number=os.environ['FOODIFY_QA_ADMIN_PHONE'], role='admin'); user.is_admin=True; user.save(update_fields=['is_admin'])";
  execFileSync(python, ['-c', code], {
    cwd: backendRoot,
    env: {
      ...process.env,
      DJANGO_SETTINGS_MODULE: 'qa_customer_settings',
      FOODIFY_QA_ADMIN_EMAIL: adminEmail,
      FOODIFY_QA_ADMIN_PASSWORD: adminPassword,
      FOODIFY_QA_ADMIN_PHONE: String(BigInt(`0x${identity.slice(8, 20)}`) % 10000000000n).padStart(10, '0'),
    },
    stdio: 'pipe',
  });
  report.admin_email = adminEmail;
}

function command(ws, method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

function readCommands(ws) {
  ws.on('message', (raw) => {
    const message = JSON.parse(raw.toString());
    if (!message.id || !pending.has(message.id)) return;
    const item = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) item.reject(new Error(`${message.error.message}: ${message.error.data || ''}`));
    else item.resolve(message.result || {});
  });
  ws.on('error', (error) => {
    for (const item of pending.values()) item.reject(error);
    pending.clear();
  });
}

async function evaluate(expression) {
  const result = await command(socket, 'Runtime.evaluate', {
    expression, returnByValue: true, awaitPromise: true, userGesture: true,
  });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'Page evaluation failed');
  return result.result?.value;
}

async function navigate(url) {
  await command(socket, 'Page.navigate', { url });
  await waitFor(() => evaluate('document.readyState === "complete" || document.readyState === "interactive"'), `page ${url}`);
  await delay(300);
}

async function fill(id, value) {
  const encoded = JSON.stringify(String(value));
  await waitFor(() => evaluate(`!!document.getElementById(${JSON.stringify(id)})`), `#${id} field`);
  const changed = await evaluate(`(() => {
    const el = document.getElementById(${JSON.stringify(id)});
    el.focus();
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
    if (setter) setter.call(el, ${encoded}); else el.value = ${encoded};
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return el.value === ${encoded};
  })()`);
  assert(changed, `Could not enter text in #${id}`);
}

async function clickButton(text) {
  const query = JSON.stringify(text);
  const clicked = await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((node) => node.innerText.trim() === ${query} && !node.disabled);
    if (!button) return false;
    button.click();
    return true;
  })()`);
  assert(clicked, `Button not found or disabled: ${text}`);
}

async function waitPath(pathname) {
  await waitFor(() => evaluate(`location.pathname === ${JSON.stringify(pathname)}`), `route ${pathname}`);
  await delay(250);
}

async function waitText(text, selector = 'body') {
  const encoded = JSON.stringify(text);
  await waitFor(() => evaluate(`(document.querySelector(${JSON.stringify(selector)})?.innerText || '').includes(${encoded})`), `text "${text}"`);
}

async function screenshot(name) {
  const result = await command(socket, 'Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const target = path.join(outputDir, name);
  await fs.writeFile(target, Buffer.from(result.data, 'base64'));
  report.screenshots.push(target);
}

async function reviewViewports(screenName) {
  const screenViewports = screenName === 'food-catalog'
    ? [[320, 568, 'small-phone'], ...viewports] : viewports;
  for (const [width, height, name] of screenViewports) {
    await command(socket, 'Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width < 600,
    });
    await evaluate('window.scrollTo(0, 0)');
    await delay(150);
    const overflow = await evaluate('document.documentElement.scrollWidth > document.documentElement.clientWidth + 1');
    await screenshot(`${screenName}-${name}.png`);
    report.viewports.push({ screen: screenName, name, width, height, horizontal_overflow: overflow });
    if (screenName === 'food-catalog') {
      report.catalog_controls ||= [];
      report.catalog_controls.push({width,height,...await evaluate(`(() => {
        const card=document.querySelector('.tab-pane.active .Item_card') || document.querySelector('.Item_card');
        const box=card.getBoundingClientRect();
        return { controls: [...card.querySelectorAll('h2, .item-price, button')].map(node => {
          const r=node.getBoundingClientRect();
          return {text:node.innerText, width:r.width,height:r.height,inside_card:r.left>=box.left && r.right<=box.right && r.top>=box.top && r.bottom<=box.bottom};
        }) };
      })()`)});
    }
  }
}

async function accessibilityGaps() {
  return evaluate(`(() => [...document.querySelectorAll('button, a, input, textarea, select')]
    .filter((node) => node.getClientRects().length)
    .filter((node) => {
      if (node.matches('input[type="hidden"]')) return false;
      const label = node.getAttribute('aria-label') || node.getAttribute('title') || node.innerText ||
        node.querySelector('img[alt]')?.getAttribute('alt') ||
        (node.labels?.length && [...node.labels].map((item) => item.innerText).join(' ')) ||
        (node.id && document.querySelector('label[for="' + CSS.escape(node.id) + '"]')?.innerText);
      return !label || !label.trim();
    }).map((node) => node.tagName.toLowerCase() + (node.id ? '#' + node.id : '')))()`);
}

async function askAssistant(question) {
  if (!(await evaluate("!!document.querySelector('.help-panel')"))) await evaluate("document.querySelector('.help-launcher').click()");
  const before = await evaluate("document.querySelectorAll('.help-message-assistant').length");
  await fill('help-question', question);
  await command(socket, 'Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await command(socket, 'Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await waitFor(() => evaluate(`document.querySelectorAll('.help-message-assistant').length > ${before}`), 'assistant answer');
  return evaluate("[...document.querySelectorAll('.help-message-assistant p')].at(-1).innerText");
}

async function checkAnswer(question, expected) {
  const answer = await askAssistant(question);
  report.assistant_checks ||= [];
  report.assistant_checks.push({ question, answer, passed: answer.includes(expected) });
}

async function reviewAssistant(orderId) {
  await evaluate("document.querySelectorAll('.Toastify__close-button').forEach(button => button.click())");
  await checkAnswer(`Track order #${orderId}`, `Order #${orderId} is Pending`);
  await checkAnswer(`What did I order in #${orderId}?`, 'QA Dhokla');
  await checkAnswer(`Total for order #${orderId}`, '₹136.20');
  await checkAnswer(`Payment status for order #${orderId}`, 'Payment status: Pending');
  await checkAnswer(`Delivery address for order #${orderId}`, address);
  await checkAnswer(`When was order #${orderId} placed?`, 'was placed');
  await checkAnswer(`When will order #${orderId} arrive?`, 'does not have a live delivery ETA');
  await checkAnswer(`Can I cancel order #${orderId}?`, 'can be cancelled');
  await checkAnswer(`Missing items in order #${orderId}`, 'Report an issue');
  await checkAnswer(`Can I change the address for order #${orderId}?`, 'requested change');
  await checkAnswer('Show all my orders', `#${orderId}`);
  await checkAnswer('Track order #999999999', 'could not find order #999999999');
  await checkAnswer('What is the weather today?', 'I can answer order status');
  await command(socket, 'Network.setBlockedURLs', { urls: ['*food/orders/*'] });
  await checkAnswer('Track my order', 'Please try again');
  await command(socket, 'Network.setBlockedURLs', { urls: [] });
  await checkAnswer('Track my order', `Order #${orderId}`);
  report.assistant_layouts = [];
  for (const [width, height, name] of [[320,568,'small-phone'],[390,844,'phone'],[844,390,'landscape'],[390,450,'short-viewport'],[768,1024,'tablet'],[1440,1000,'desktop']]) {
    await command(socket, 'Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    await delay(100);
    await evaluate("(() => { const log = document.querySelector('.help-messages'); log.scrollTop = log.scrollHeight; })()");
    const bounds = await evaluate(`(() => {
      const p=document.querySelector('.help-panel'), r=p.getBoundingClientRect();
      const input=document.querySelector('#help-question').getBoundingClientRect();
      return { visible: r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
        input_visible: input.top >= 0 && input.bottom <= innerHeight,
        overflow: p.scrollWidth > p.clientWidth + 1,
        top: r.top, bottom: r.bottom };
    })()`);
    report.assistant_layouts.push({name,width,height,...bounds});
    await screenshot(`assistant-${name}.png`);
  }
  await fill('help-question', '');
  await command(socket, 'Input.dispatchKeyEvent', { type:'keyDown', key:'Escape', code:'Escape', windowsVirtualKeyCode:27 });
  await command(socket, 'Input.dispatchKeyEvent', { type:'keyUp', key:'Escape', code:'Escape', windowsVirtualKeyCode:27 });
  report.assistant_escape_closes = await evaluate("!document.querySelector('.help-panel')");
  report.assistant_focus_returns = await evaluate("document.activeElement === document.querySelector('.help-launcher')");
}

async function reviewCustomerPage(name) {
  await waitFor(() => evaluate('[...document.images].every(image => image.complete && image.naturalWidth > 0)'), `loaded images on ${name}`);
  await evaluate("document.querySelectorAll('.Toastify__close-button').forEach(button => button.click())");
  await reviewViewports(name);
  report.customer_page_reviews ||= [];
  report.customer_page_reviews.push({ page: name, unnamed_controls: await accessibilityGaps(),
    broken_images: await evaluate("[...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => ({alt:i.alt,src:i.getAttribute('src')}))") });
}

async function verifyPasswordRecovery() {
  const setFields = async (values) => evaluate(`(() => {
    const inputs=[...document.querySelectorAll('.password_recovery input')];
    ${JSON.stringify(values)}.forEach((value,index) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(inputs[index],value);
      inputs[index].dispatchEvent(new Event('input',{bubbles:true}));
    });
  })()`);
  await navigate(`${frontendUrl}/forgot-password`);
  await waitFor(() => evaluate("!!document.querySelector('.password_recovery input')"), 'forgot password form');
  await setFields([email]);
  await clickButton('Send reset link');
  await waitText('If an account exists for that email');
  await reviewCustomerPage('password-recovery');
  // Generate a token for the disposable QA identity; external email delivery is not claimed.
  const code = "import os,sys,django,json; django.setup(); from account.models import User; from django.contrib.auth.tokens import PasswordResetTokenGenerator; from django.utils.http import urlsafe_base64_encode; from django.utils.encoding import force_bytes; u=User.objects.get(email=sys.argv[1]); print(json.dumps({'uid':urlsafe_base64_encode(force_bytes(u.pk)),'token':PasswordResetTokenGenerator().make_token(u)}))";
  const reset = JSON.parse(execFileSync(python,['-c',code,email],{cwd:backendRoot,env:{...process.env,DJANGO_SETTINGS_MODULE:'qa_customer_settings'},encoding:'utf8'}));
  await navigate(`${frontendUrl}/reset-password/${reset.uid}/${reset.token}`);
  await setFields([password, 'Different-QA-Password!']);
  await clickButton('Reset password');
  await waitText('Passwords do not match.');
  await setFields([password,password]);
  await clickButton('Reset password');
  await waitText('Password updated. You can now sign in.');
  await waitPath('/login');
  await navigate(`${frontendUrl}/reset-password/${reset.uid}/${reset.token}`);
  await setFields([password,password]);
  await clickButton('Reset password');
  await waitFor(() => evaluate("!!document.querySelector('.password_recovery [role=alert]')"), 'used reset token rejected');
  report.password_recovery_verified = { request:true, mismatch:true, valid_reset:true, token_reuse_rejected:true, delivery:'console backend; token generated for QA fixture, no external inbox test' };
  await navigate(`${frontendUrl}/login`);
}

async function run() {
  await fs.mkdir(outputDir, { recursive: true });
  await openPage();
  if (process.env.FOODIFY_QA_CATALOG_ONLY === '1') {
    await navigate(`${frontendUrl}/food2`);
    await waitFor(() => evaluate("!!document.querySelector('.Item_card')"), 'catalog');
    await reviewCustomerPage('food-catalog');
    report.success = report.catalog_controls.every(view => view.controls.every(control => control.inside_card && control.width > 0 && control.height > 0));
    await fs.writeFile(path.join(outputDir, 'results.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  await navigate(`${frontendUrl}/register`);
  await waitFor(() => evaluate("!!document.getElementById('register-email')"), 'registration ready');
  await reviewCustomerPage('register');
  await checkAnswer('Track my order', 'Please sign in');
  await evaluate("document.querySelector('.help-launcher').click()");
  await fill('register-first-name', 'Foodify');
  await fill('register-last-name', 'QA');
  await fill('register-email', email);
  await fill('register-mobile', phone);
  await fill('register-password', password);
  await fill('register-confirm-password', password);
  await clickButton('Register');
  await waitPath('/login');
  await verifyPasswordRecovery();
  await reviewCustomerPage('login');

  await fill('login-email', email);
  await fill('login-password', password);
  await clickButton('Login');
  await waitFor(() => evaluate("Boolean(localStorage.getItem('access_token'))"), 'customer access token');
  await waitPath('/');

  await command(socket, 'Network.setBlockedURLs', { urls: ['*food/orders/*'] });
  await navigate(`${frontendUrl}/order`);
  await waitFor(() => evaluate("document.querySelector('[role=alert]')?.innerText.includes('Failed to fetch')"), 'customer order error state');
  assert(!(await evaluate("document.body.innerText.includes('No current orders')")), 'A failed history request must not appear as an empty order list.');
  report.customer_error_state_verified = true;
  await command(socket, 'Network.setBlockedURLs', { urls: [] });
  await clickButton('Try again');
  await waitText('No current orders');
  await waitText('No past orders yet');
  await checkAnswer('Track my order', 'could not find a current order');
  await evaluate("document.querySelector('.help-launcher').click()");
  report.customer_empty_state_verified = true;

  await navigate(`${frontendUrl}/profile`);
  await waitFor(() => evaluate("!!document.getElementById('profile-name')?.value"), 'loaded profile');
  await clickButton('Edit profile');
  await fill('profile-name', 'Foodify Customer QA');
  await clickButton('Save profile');
  await waitText('Profile updated successfully.');
  await navigate(`${frontendUrl}/profile`);
  await waitFor(() => evaluate("document.getElementById('profile-name')?.value === 'Foodify Customer QA'"), 'profile persisted');
  report.profile_edit_verified = true;
  await fill('saved-address', address);
  await fill('saved-country', 'India');
  await fill('saved-state', 'Gujarat');
  await fill('saved-city', 'Ahmedabad');
  await fill('saved-pincode', '380001');
  await clickButton('Add Location');
  await waitText('Address added successfully.');
  await reviewCustomerPage('profile');
  assert(!(await evaluate("!!document.getElementById('profile-address')")), 'Duplicate read-only address fields remain.');
  await waitText('Delivery addresses');

  await navigate(`${frontendUrl}/home`);
  await waitFor(() => evaluate("!!document.querySelector(\"button[aria-label='View QA Dhokla']\")"), 'seeded QA Dhokla');
  await reviewCustomerPage('home');
  await evaluate("document.querySelector(\"button[aria-label='View QA Dhokla']\").click()");
  await waitFor(() => evaluate("!!document.querySelector('.menu-details')"), 'menu detail dialog');
  await evaluate("document.querySelector('.menu-details .favorite_save').click()");
  await waitText('Saved to favorites');
  await navigate(`${frontendUrl}/favourite`);
  await waitText('QA Dhokla');
  await reviewCustomerPage('favorites');
  await clickButton('Remove');
  await waitText('No favorites saved yet');
  report.favorite_add_remove_verified = true;
  await navigate(`${frontendUrl}/home`);
  await waitFor(() => evaluate("!!document.querySelector(\"button[aria-label='View QA Dhokla']\")"), 'menu loaded');
  await evaluate("document.querySelector(\"button[aria-label='View QA Dhokla']\").click()");
  await waitFor(() => evaluate("!!document.querySelector('.menu-details')"), 'item detail reopened');
  await evaluate("[...document.querySelectorAll('.menu-details button')].find(button => button.innerText.trim() === 'ADD')?.click()");
  await waitPath('/cart');
  await waitText('QA Dhokla');
  await evaluate("document.querySelector('[aria-label=\"Increase QA Dhokla quantity\"]').click()");
  await waitFor(() => evaluate("document.querySelector('[aria-label=\"Quantity for QA Dhokla\"]')?.value === '2'"), 'quantity increased');
  await waitFor(() => evaluate("!document.querySelector('[aria-label=\"Decrease QA Dhokla quantity\"]')?.disabled"), 'quantity save confirmed');
  await evaluate("document.querySelector('[aria-label=\"Decrease QA Dhokla quantity\"]').click()");
  await waitFor(() => evaluate("document.querySelector('[aria-label=\"Quantity for QA Dhokla\"]')?.value === '1'"), 'quantity decreased');
  await waitFor(() => evaluate("[...document.querySelectorAll('button')].some(button => button.innerText.trim() === 'Checkout' && !button.disabled)"), 'cart ready for checkout');
  const cartTotal = await evaluate("document.querySelector('.cart_total').innerText");
  assert(cartTotal.includes('136.20 Rs'), 'Cart total does not match one discounted item.');
  report.cart_quantity_verified = true;
  await reviewCustomerPage('cart');
  await waitFor(() => evaluate("!!document.querySelector('input[name=delivery_address]:checked')"), 'selected delivery address');
  await clickButton('Checkout');
  await waitPath('/payment');
  await waitFor(() => evaluate("!!document.querySelector('.payment_summary')"), 'payment summary');
  await reviewCustomerPage('payment');
  const paymentText = await evaluate("document.querySelector('.payment_summary').innerText");
  assert(paymentText.includes('Subtotal after discount') && paymentText.includes('already included'), 'Discount explanation is ambiguous.');
  assert(paymentText.includes('Total payable'), 'Checkout total was not shown before payment.');
  assert(paymentText.includes(address), 'Checkout did not show the saved delivery address.');
  const checkoutOrder = await evaluate("JSON.parse(localStorage.getItem('checkout_order'))");
  assert(Number(checkoutOrder.Total) === 136.20, 'Saved checkout total does not match the cart.');
  assert(checkoutOrder.items?.length === 1 && checkoutOrder.items[0].Quantity === 1, 'Saved order quantity does not match the cart.');
  report.cart_checkout_consistency = { quantity: checkoutOrder.items[0].Quantity, total: checkoutOrder.Total };
  await clickButton('Continue');
  await waitPath('/order');
  await waitText('My Orders', 'h1');
  await waitText('QA Dhokla');
  const orderText = await evaluate('document.body.innerText');
  assert(orderText.includes(address), 'Order history did not preserve the selected delivery address.');
  assert(orderText.includes('Pending'), 'Customer order history did not show Pending status.');
  assert(orderText.includes('QA Dhokla × 1') && orderText.includes('₹136.20'), 'Order history does not match the confirmed checkout.');
  const heading = await evaluate("document.querySelector('article.orderitem_box h3')?.innerText || ''");
  const orderId = heading.split('#').at(-1).trim();
  assert(orderId, 'Could not read the created order ID.');
  report.order_id = orderId;
  report.order_history_verified = true;
  await command(socket, 'Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await command(socket, 'Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  report.keyboard_focus_visible = await evaluate("!!document.activeElement && document.activeElement !== document.body && !!document.activeElement.getClientRects().length");
  report.accessibility_gaps = await accessibilityGaps();
  await reviewViewports('customer-order');
  await reviewAssistant(orderId);

  await clickButton('Report an issue');
  await fill(`order-support-${orderId}`, 'Disposable QA test: please verify order support.');
  await clickButton('Send report');
  await waitText('Your report was sent to the Foodify team.');
  report.order_support_verified = true;
  await clickButton('Cancel order');
  await waitText('Cancelled', '.order_status');
  await checkAnswer(`Track order #${orderId}`, `Order #${orderId} is Cancelled`);
  report.cancellation_and_live_bot_update_verified = true;
  await evaluate("document.querySelector('.help-launcher').click()");
  await navigate(`${frontendUrl}/food2`);
  await waitFor(() => evaluate("!!document.querySelector('.Item_card')"), 'food catalog');
  await reviewCustomerPage('food-catalog');
  await command(socket, 'Emulation.setDeviceMetricsOverride', {width:390,height:844,deviceScaleFactor:1,mobile:true});
  const addPoint = await evaluate(`(() => {
    const card=[...document.querySelectorAll('.tab-pane.active .Item_card')].find(card => card.querySelector('h2')?.innerText === 'QA Dhokla');
    const button=[...card.querySelectorAll('button')].find(button => button.innerText === 'Add');
    button.scrollIntoView({block:'center',behavior:'instant'});
    const r=button.getBoundingClientRect();
    return {x:r.x+r.width/2,y:r.y+r.height/2,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2) === button};
  })()`);
  assert(addPoint.hit, 'Mobile catalog Add button is covered or clipped.');
  await screenshot('catalog-add-action-phone.png');
  await command(socket, 'Input.dispatchMouseEvent', {type:'mousePressed',x:addPoint.x,y:addPoint.y,button:'left',clickCount:1});
  await command(socket, 'Input.dispatchMouseEvent', {type:'mouseReleased',x:addPoint.x,y:addPoint.y,button:'left',clickCount:1});
  await waitPath('/cart');
  await waitFor(() => evaluate("!!document.querySelector('[aria-label=\"Remove QA Dhokla from cart\"]')"), 'mobile catalog item added');
  await evaluate("document.querySelector('[aria-label=\"Remove QA Dhokla from cart\"]').click()");
  await waitText('Your food cart is empty');
  report.mobile_catalog_add_and_cart_remove_verified = true;
  await navigate(`${frontendUrl}/about`);
  await reviewCustomerPage('about');
  await evaluate("document.getElementById('basic-nav-dropdown').click()");
  await waitText('Logout');
  await evaluate("[...document.querySelectorAll('a')].find(a => a.innerText.trim() === 'Logout').click()");
  await waitPath('/login');
  report.logout_clears_tokens = await evaluate("!localStorage.getItem('access_token') && !localStorage.getItem('refresh_token')");
  report.logout_remaining_state = await evaluate("Object.keys(localStorage).filter(k => /checkout|favorite/.test(k))");
  await checkAnswer('Track my order', 'Please sign in');
  await evaluate("document.querySelector('.help-launcher').click()");

  await evaluate('localStorage.clear()');
  await navigate(`${frontendUrl}/login`);
  await fill('login-email', report.admin_email);
  await fill('login-password', adminPassword);
  await clickButton('Login');
  await waitFor(() => evaluate("Boolean(localStorage.getItem('access_token'))"), 'admin access token');
  await waitFor(() => evaluate("!!document.querySelector('nav[aria-label=\"Administrator navigation\"]')"), 'administrator navigation');
  await command(socket, 'Network.setBlockedURLs', { urls: ['*food/orderlist/*'] });
  await navigate(`${frontendUrl}/adminorder`);
  await waitFor(() => evaluate("[...document.querySelectorAll('button')].some(button => button.innerText.trim() === 'Refresh')"), 'admin orders screen');
  await waitFor(() => evaluate("document.querySelector('[role=alert]')?.innerText.includes('Failed to fetch')"), 'admin order error state');
  report.admin_error_state_verified = true;
  await command(socket, 'Network.setBlockedURLs', { urls: [] });
  await clickButton('Refresh');
  await waitText(`#${orderId}`);
  const adminText = await evaluate('document.body.innerText');
  assert(adminText.includes(`#${orderId}`), 'Admin orders did not show the customer order.');
  report.admin_order_screen_verified = true;
  report.admin_accessibility_gaps = await accessibilityGaps();
  await reviewViewports('admin-orders');

  report.assistant_hidden_for_admin = await evaluate("!document.querySelector('.help-launcher')");
  assert(report.assistant_checks.every(check => check.passed), 'Assistant answer checks failed.');
  assert(report.assistant_layouts.every(check => check.visible && check.input_visible && !check.overflow), 'Assistant viewport checks failed.');
  assert(report.assistant_escape_closes && report.assistant_focus_returns, 'Assistant keyboard checks failed.');
  assert(report.assistant_hidden_for_admin, 'Assistant should be customer-only.');
  assert(report.customer_page_reviews.every(page => !page.unnamed_controls.length && !page.broken_images.length), 'Customer page controls or images failed review.');
  assert(report.viewports.every(view => !view.horizontal_overflow), 'A page exceeds the viewport width.');
  assert(report.catalog_controls.every(view => view.controls.every(control => control.inside_card && control.height > 0 && control.width > 0)), 'Catalog content is clipped.');

  report.success = true;
  await fs.writeFile(path.join(outputDir, 'results.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  assert(!report.accessibility_gaps.length && !report.admin_accessibility_gaps.length, 'One or more visible controls have no accessible name.');
  assert(report.keyboard_focus_visible, 'Keyboard focus was not visible on the customer order page.');
  assert(!report.viewports.some((item) => item.horizontal_overflow), 'One or more order screens overflow horizontally.');
}

try {
  await run();
} catch (error) {
  report.success = false;
  report.error = error.stack || String(error);
  if (socket?.readyState === WebSocket.OPEN) {
    try {
      report.failure_url = await evaluate('location.href');
      report.failure_page_text = (await evaluate('document.body.innerText')).slice(0, 4000);
      await screenshot('failure.png');
    } catch (captureError) { report.capture_error = captureError.message; }
  }
  await fs.mkdir(outputDir, { recursive: true });
  await fs.writeFile(path.join(outputDir, 'results.json'), JSON.stringify(report, null, 2));
  console.error(JSON.stringify(report, null, 2));
  process.exitCode = 1;
} finally {
  socket?.close();
  if (edgeProcess?.pid) spawnSync('taskkill', ['/PID', String(edgeProcess.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
}

