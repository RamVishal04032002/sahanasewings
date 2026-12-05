const STORAGE_KEY = 'sahana_shop_manager_db_v1';
const DEFAULT_STATUS = ['New Request', 'Assigned', 'Visit Scheduled', 'In Progress', 'Waiting for Spare Parts', 'Completed', 'Payment Pending', 'Closed', 'Rejected'];
const STATUS_TAMIL = {
  'New Request': 'புதிய கோரிக்கை',
  Assigned: 'ஒதுக்கப்பட்டது',
  'Visit Scheduled': 'வருகை திட்டமிடப்பட்டது',
  'In Progress': 'பணி நடைபெறுகிறது',
  'Waiting for Spare Parts': 'உதிரிபாகங்களுக்காக காத்திருக்கிறது',
  Completed: 'முடிக்கப்பட்டது',
  'Payment Pending': 'கட்டணம் நிலுவையில் உள்ளது',
  Closed: 'நிறைவு செய்யப்பட்டது',
  Rejected: 'நிராகரிக்கப்பட்டது'
};

const state = {
  businessName: 'Sahana Sewings',
  customerPortalUrl: '',
  technicians: ['Ravi', 'Kumar', 'Service Team 1'],
  jobs: [],
  inventory: [],
  payments: []
};

const els = {};
let supabaseClient = null;
let realtimeChannel = null;
let activeStaffId = '';

function showAuthMessage(text, type = 'error') {
  const box = document.getElementById('authMessage');
  if (!box) return;
  box.textContent = text;
  box.classList.remove('hidden', 'success', 'error');
  box.classList.add(type);
}

function saveCustomerPortalUrl() {
  const value = document.getElementById('customerPortalUrl').value.trim();
  if (value) {
    let parsed;
    try {
      parsed = new URL(value);
    } catch {
      showMessage('Enter a valid customer portal URL.', 'error');
      return;
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      showMessage('Customer portal URL must start with https:// or http://.', 'error');
      return;
    }
    state.customerPortalUrl = parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } else {
    state.customerPortalUrl = '';
  }
  saveData();
  showMessage(state.customerPortalUrl ? 'Customer portal link saved.' : 'Customer portal link cleared.', 'success');
}

function base64UrlToBytes(value) {
  const padded = value + '='.repeat((4 - value.length % 4) % 4);
  const base64 = padded.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), character => character.charCodeAt(0));
}

async function syncPushNotificationStatus() {
  const status = document.getElementById('pushNotificationStatus');
  const enableButton = document.getElementById('enablePushNotificationsBtn');
  const disableButton = document.getElementById('disablePushNotificationsBtn');
  if (!status || !enableButton || !disableButton || !activeStaffId) return;

  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    status.textContent = 'Push notifications are not supported by this browser.';
    enableButton.disabled = true;
    disableButton.disabled = true;
    return;
  }

  const registration = await navigator.serviceWorker.getRegistration('./');
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  if (subscription) {
    const { data, error } = await supabaseClient
      .from('push_subscriptions')
      .select('id')
      .eq('user_id', activeStaffId)
      .eq('endpoint', subscription.endpoint)
      .maybeSingle();
    if (error) throw error;
    status.textContent = data
      ? 'Notifications are enabled on this device.'
      : 'This browser has a push subscription that is not linked to your staff account.';
    disableButton.disabled = !data;
  } else {
    status.textContent = Notification.permission === 'denied'
      ? 'Notifications are blocked in this browser. Allow them in browser settings before enabling.'
      : 'Notifications are not enabled on this device.';
    disableButton.disabled = true;
  }
  enableButton.disabled = Notification.permission === 'denied';
}

async function enablePushNotifications() {
  const config = window.SAHANA_SUPABASE_CONFIG || {};
  if (!activeStaffId) throw new Error('Sign in to a staff account before enabling notifications.');
  if (!config.vapidPublicKey || config.vapidPublicKey.startsWith('YOUR_')) {
    throw new Error('Add the VAPID public key to the manager app supabase-config.js first.');
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    throw new Error('This browser does not support push notifications.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    await syncPushNotificationStatus();
    throw new Error('Notification permission was not granted. Enable it in this browser’s site settings.');
  }

  const registration = await navigator.serviceWorker.register('./service-worker.js');
  const applicationServerKey = base64UrlToBytes(config.vapidPublicKey);
  let subscription = await registration.pushManager.getSubscription();
  if (subscription) {
    const existingKey = subscription.options.applicationServerKey;
    const matchesKey = existingKey &&
      Array.from(new Uint8Array(existingKey)).every((byte, index) => byte === applicationServerKey[index]) &&
      new Uint8Array(existingKey).length === applicationServerKey.length;
    if (!matchesKey) {
      const { error } = await supabaseClient
        .from('push_subscriptions')
        .delete()
        .eq('user_id', activeStaffId)
        .eq('endpoint', subscription.endpoint);
      if (error) throw error;
      await subscription.unsubscribe();
      subscription = null;
    }
  }
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey
    });
  }
  const subscriptionJson = subscription.toJSON();
  const { error: deleteError } = await supabaseClient
    .from('push_subscriptions')
    .delete()
    .eq('user_id', activeStaffId)
    .eq('endpoint', subscription.endpoint);
  if (deleteError) throw deleteError;

  const { error: insertError } = await supabaseClient
    .from('push_subscriptions')
    .insert({
      user_id: activeStaffId,
      endpoint: subscription.endpoint,
      subscription: subscriptionJson,
      manager_url: new URL('./', window.location.href).toString()
    });
  if (insertError) throw insertError;

  await syncPushNotificationStatus();
  showMessage('Push notifications are enabled on this device.', 'success');
}

async function disablePushNotifications() {
  if (!activeStaffId) throw new Error('Sign in to a staff account first.');
  const registration = await navigator.serviceWorker.getRegistration('./');
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  if (!subscription) {
    await syncPushNotificationStatus();
    return;
  }

  const { error } = await supabaseClient
    .from('push_subscriptions')
    .delete()
    .eq('user_id', activeStaffId)
    .eq('endpoint', subscription.endpoint);
  if (error) throw error;
  const unsubscribed = await subscription.unsubscribe();
  if (!unsubscribed) throw new Error('The browser could not disable this push subscription.');
  await syncPushNotificationStatus();
  showMessage('Push notifications were disabled on this device.', 'success');
}

async function loadSharedJobs() {
  const [{ data, error }, { data: technicians, error: techniciansError }] = await Promise.all([
    supabaseClient
    .from('service_jobs')
    .select('id, job_data, status, customer_request, machine_photo_paths, bill_path, created_at, updated_at')
    .order('created_at', { ascending: false }),
    supabaseClient
      .from('technicians')
      .select('name')
      .order('name', { ascending: true })
  ]);
  if (error) throw error;
  if (techniciansError) throw techniciansError;

  const legacyJobIds = new Map(data
    .filter(row => row.job_data?.previousId)
    .map(row => [row.job_data.previousId, row.id]));
  let paymentLinksUpdated = false;
  state.payments = state.payments.map(payment => {
    const currentJobId = legacyJobIds.get(payment.jobId);
    if (!currentJobId) return payment;
    paymentLinksUpdated = true;
    return { ...payment, jobId: currentJobId };
  });
  if (paymentLinksUpdated) saveData();

  state.jobs = data.map(row => ({
    ...row.job_data,
    id: row.id,
    status: row.status,
    customerRequest: row.customer_request,
    machinePhotoPaths: row.machine_photo_paths || [],
    billPath: row.bill_path || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }));
  state.technicians = technicians.map(technician => technician.name);
}

async function verifyAndOpenStaffApp(user) {
  if (!user || activeStaffId === user.id) return;
  const { data, error } = await supabaseClient
    .from('staff_users')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error || !data) {
    activeStaffId = '';
    await supabaseClient.auth.signOut();
    showAuthMessage(error ? error.message : 'This account is not authorized for staff access.');
    return;
  }

  try {
    await loadSharedJobs();
    activeStaffId = user.id;
    document.getElementById('staffAuthPanel').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    renderAll();
    setPage('dashboard');
    void syncPushNotificationStatus().catch(error => {
      console.error('Could not check push notification status.', error);
    });

    if (realtimeChannel) supabaseClient.removeChannel(realtimeChannel);
    realtimeChannel = supabaseClient
      .channel('staff-service-job-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_jobs' }, async event => {
        try {
          await loadSharedJobs();
          renderAll();
          if (event.eventType === 'INSERT' && event.new.customer_request) {
            showMessage(`New customer service request received: ${event.new.id}`, 'success');
          }
        } catch (loadError) {
          console.error('Failed to refresh customer requests.', loadError);
          showMessage('Could not refresh shared service requests.', 'error');
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'technicians' }, async () => {
        try {
          const { data, error } = await supabaseClient
            .from('technicians')
            .select('name')
            .order('name', { ascending: true });
          if (error) throw error;
          state.technicians = data.map(technician => technician.name);
          renderTechnicianOptions();
          renderTechnicianList();
        } catch (loadError) {
          console.error('Failed to refresh shared technicians.', loadError);
          showMessage('Could not refresh the technician list.', 'error');
        }
      })
      .subscribe();
  } catch (loadError) {
    console.error('Failed to load shared service jobs.', loadError);
    showAuthMessage(`Could not connect to shared jobs: ${loadError.message}`);
  }
}

async function initializeSharedApp() {
  const config = window.SAHANA_SUPABASE_CONFIG || {};
  const configured = window.supabase && config.url && !config.url.startsWith('YOUR_') &&
    config.anonKey && !config.anonKey.startsWith('YOUR_');
  const loginPanel = document.getElementById('staffAuthPanel');
  loginPanel.classList.remove('hidden');

  if (!configured) {
    showAuthMessage('Set your Supabase project URL and publishable/anon key in supabase-config.js.');
    document.getElementById('staffLoginForm').querySelector('button[type="submit"]').disabled = true;
    return;
  }

  supabaseClient = window.supabase.createClient(config.url, config.anonKey);
  document.getElementById('staffLoginForm').addEventListener('submit', async event => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    showAuthMessage('Signing in...', 'success');
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email: document.getElementById('staffEmail').value.trim(),
      password: document.getElementById('staffPassword').value
    });
    button.disabled = false;
    if (error) {
      showAuthMessage(error.message);
      return;
    }
    await verifyAndOpenStaffApp(data.user);
  });

  document.getElementById('staffSignOutBtn').addEventListener('click', async () => {
    const { error } = await supabaseClient.auth.signOut();
    if (error) {
      showMessage(`Sign out failed: ${error.message}`, 'error');
      return;
    }
    activeStaffId = '';
  });

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      window.setTimeout(() => verifyAndOpenStaffApp(session.user), 0);
    } else {
      activeStaffId = '';
      state.jobs = [];
      document.getElementById('appShell').classList.add('hidden');
      loginPanel.classList.remove('hidden');
    }
  });

  const { data, error } = await supabaseClient.auth.getSession();
  if (error) {
    showAuthMessage(`Could not check sign-in: ${error.message}`);
    return;
  }
  if (data.session?.user) await verifyAndOpenStaffApp(data.session.user);
}

function loadData() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    saveData();
    return;
  }

  try {
    const parsed = JSON.parse(raw);
    Object.assign(state, parsed);
    if (!Array.isArray(state.jobs)) state.jobs = [];
    if (!Array.isArray(state.inventory)) state.inventory = [];
    if (!Array.isArray(state.payments)) state.payments = [];
    if (!Array.isArray(state.technicians)) state.technicians = [];
    if (!state.businessName) state.businessName = 'Sahana Sewings';
    if (typeof state.customerPortalUrl !== 'string') state.customerPortalUrl = '';
  } catch (error) {
    console.warn('Failed to parse local DB, resetting to defaults.', error);
    state.jobs = [];
    state.inventory = [];
    state.payments = [];
    state.technicians = ['Ravi', 'Kumar', 'Service Team 1'];
    state.businessName = 'Sahana Sewings';
    saveData();
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

async function clearAllData(password) {
  try {
    const { data: userData, error: userError } = await supabaseClient.auth.getUser();
    if (userError) throw userError;
    if (!userData.user?.email) throw new Error('Could not identify the signed-in staff account.');

    const { error: authError } = await supabaseClient.auth.signInWithPassword({
      email: userData.user.email,
      password
    });
    if (authError) throw new Error('Password is incorrect. No data was deleted.');

    const { data: jobs, error: jobsError } = await supabaseClient
      .from('service_jobs')
      .select('machine_photo_paths, bill_path');
    if (jobsError) throw jobsError;

    const documentPaths = [...new Set(jobs.flatMap(job => [
      ...(job.machine_photo_paths || []),
      job.bill_path
    ]).filter(Boolean))];

    for (let index = 0; index < documentPaths.length; index += 100) {
      const { error: storageError } = await supabaseClient.storage
        .from('service-documents')
        .remove(documentPaths.slice(index, index + 100));
      if (storageError) throw storageError;
    }

    const { error: remoteError } = await supabaseClient
      .from('service_jobs')
      .delete()
      .not('id', 'is', null);
    if (remoteError) throw remoteError;
  } catch (error) {
    console.error('Failed to clear shared service jobs.', error);
    throw error;
  }

  const defaults = {
    businessName: 'Sahana Sewings',
    customerPortalUrl: state.customerPortalUrl,
    technicians: state.technicians,
    jobs: [],
    inventory: [],
    payments: [],
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
  } catch (error) {
    console.error('Could not reset local app settings after clearing shared data.', error);
    throw new Error('Shared jobs were deleted, but local settings could not be reset. Check browser storage permissions.');
  }

  Object.assign(state, defaults);
  renderAll();
  setPage('dashboard');
  showMessage('All app data has been deleted. You can start fresh.', 'success');
}

function openClearDataDialog() {
  const dialog = document.getElementById('clearDataDialog');
  const password = document.getElementById('clearDataPassword');
  const errorBox = document.getElementById('clearDataError');
  password.value = '';
  errorBox.textContent = '';
  errorBox.classList.add('hidden');
  dialog.showModal();
  password.focus();
}

async function confirmClearAllData(event) {
  event.preventDefault();
  const password = document.getElementById('clearDataPassword').value;
  const button = document.getElementById('confirmClearDataBtn');
  const errorBox = document.getElementById('clearDataError');
  button.disabled = true;
  button.textContent = 'Verifying...';
  errorBox.classList.add('hidden');

  try {
    await clearAllData(password);
    document.getElementById('clearDataDialog').close();
  } catch (error) {
    errorBox.textContent = `Could not delete app data: ${error.message}`;
    errorBox.classList.remove('hidden');
  } finally {
    button.disabled = false;
    button.textContent = 'Verify & Delete All';
    document.getElementById('clearDataPassword').value = '';
  }
}

function cancelClearAllData() {
  document.getElementById('clearDataDialog').close();
  document.getElementById('clearDataPassword').value = '';
}

function showMessage(text, type = 'success') {
  const box = document.getElementById('messageBox');
  if (!box) return;
  if (!text) {
    box.classList.add('hidden');
    box.textContent = '';
    box.classList.remove('success', 'error');
    return;
  }
  box.textContent = text;
  box.classList.remove('hidden', 'success', 'error');
  box.classList.add(type);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function money(value) {
  return '₹' + Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function escHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[ch] || ch;
  });
}

function safeId(prefix = 'Req') {
  if (prefix === 'Req' || prefix === 'JOB') {
    let id;
    do {
      const randomValue = new Uint32Array(1);
      crypto.getRandomValues(randomValue);
      id = `Req${10000 + (randomValue[0] % 90000)}`;
    } while (state.jobs.some(job => job.id === id));
    return id;
  }

  const stamp = String(Date.now()).slice(-6);
  return `${prefix}-${stamp}`;
}

function updateBusinessNameDisplay() {
  const display = document.getElementById('businessNameDisplay');
  if (display) display.textContent = state.businessName || 'Sahana Sewings';
}

function setPage(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
  const target = document.getElementById('page-' + page);
  if (target) {
    target.classList.remove('hidden');
    target.classList.add('active');
  }

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === page);
  });

  if (page === 'jobs') renderJobs();
  if (page === 'history') renderHistory();
  if (page === 'inventory') renderInventory();
  if (page === 'payments') renderPayments();
  if (page === 'reports') renderReports();
  if (page === 'settings') {
    const businessInput = document.getElementById('businessName');
    const portalInput = document.getElementById('customerPortalUrl');
    if (businessInput) businessInput.value = state.businessName;
    if (portalInput) portalInput.value = state.customerPortalUrl;
    renderTechnicianList();
    void syncPushNotificationStatus().catch(error => {
      console.error('Could not check push notification status.', error);
      showMessage(`Could not check notification status: ${error.message}`, 'error');
    });
  }
}

function getJobBalance(job) {
  const charge = Number(job.serviceCharge || 0);
  const parts = Number(job.partsCost || 0);
  const paid = Number(job.amountPaid || 0);
  const balance = charge + parts - paid;
  return { balance: Math.max(0, balance), paymentStatus: balance <= 0 ? 'Paid' : (paid > 0 ? 'Partial Payment' : 'Pending') };
}

function normalizeJob(job) {
  const data = { ...job };
  const summary = getJobBalance(data);
  data.balance = summary.balance;
  data.paymentStatus = summary.paymentStatus;
  return data;
}

function renderDashboard() {
  const jobs = state.jobs.map(normalizeJob);
  const active = jobs.filter(job => !['Closed', 'Completed', 'Rejected'].includes(job.status)).length;
  const completed = jobs.filter(job => ['Completed', 'Closed'].includes(job.status)).length;
  const balanceTotal = jobs.reduce((sum, job) => sum + Number(job.balance || 0), 0);
  const today = new Date().toISOString().slice(0, 10);
  const todayCalls = jobs.filter(job => String(job.createdAt || '').slice(0, 10) === today).length;
  const statMarkup = `
    <div class="stat"><div class="label">Today’s Calls</div><div class="value">${todayCalls}</div><div class="hint">New records today</div></div>
    <div class="stat"><div class="label">Active Jobs</div><div class="value">${active}</div><div class="hint">Needs follow-up</div></div>
    <div class="stat"><div class="label">Completed</div><div class="value">${completed}</div><div class="hint">Completed or closed</div></div>
    <div class="stat"><div class="label">Payments Due</div><div class="value">${money(balanceTotal)}</div><div class="hint">Outstanding balance</div></div>
  `;

  document.getElementById('statsGrid').innerHTML = statMarkup;

  const recent = jobs.slice().reverse().slice(0, 6);
  document.getElementById('recentJobs').innerHTML = recent.length
    ? `<div class="table-wrap"><table><thead><tr><th>Job / Customer</th><th>Machine / Issue</th><th>Technician / Visit</th><th>Status</th><th>Balance</th></tr></thead><tbody>${recent.map(job => `
          <tr>
            <td><b>${escHtml(job.id)}</b><br>${escHtml(job.customerName)}<br><span class="muted">${escHtml(job.phone)}</span></td>
            <td>${escHtml(job.machineType)}<br><span class="muted">${escHtml(job.brandModel || '')}</span><br>${escHtml(job.issue || '')}</td>
            <td>${escHtml(job.technician || 'Not assigned')}<br><span class="muted">${escHtml(formatDate(job.visitDate))}</span></td>
            <td><span class="pill ${['Completed', 'Closed'].includes(job.status) ? 'green' : ['Payment Pending', 'Waiting for Spare Parts'].includes(job.status) ? 'yellow' : 'red'}">${escHtml(job.status || 'New Request')}</span></td>
            <td><b>${money(job.balance)}</b><br><span class="muted">${escHtml(job.paymentStatus || '')}</span></td>
          </tr>
        `).join('')}</tbody></table></div>`
    : '<div class="empty">No service jobs yet. Click “Record Customer Call” to start.</div>';

}

function renderCustomerRequests() {
  const requests = state.jobs.filter(job => job.customerRequest);
  const pending = requests.filter(job => !job.requestDecision || job.requestDecision === 'pending');
  const count = document.getElementById('newRequestCount');
  const container = document.getElementById('customerRequests');
  if (count) count.textContent = String(pending.length);
  if (!container) return;

  container.innerHTML = requests.length
    ? `<div class="table-wrap"><table><thead><tr><th>Request</th><th>Customer / Machine</th><th>Issue</th><th>Documents</th><th>Status</th><th></th></tr></thead><tbody>${requests.slice(0, 10).map(job => `
        <tr>
          <td><b>${escHtml(job.id)}</b><br><span class="muted">${escHtml(formatDate(job.createdAt))}</span></td>
          <td>${escHtml(job.customerName)}<br><span class="muted">${escHtml(job.phone)}</span><br>${escHtml([job.machineType, job.brandModel].filter(Boolean).join(' '))}</td>
          <td>${escHtml(job.issue || '')}</td>
          <td><div class="request-documents">
            ${(job.machinePhotoPaths || []).map((path, index) => `<button class="btn btn-small btn-light" data-action="open-document" data-path="${escHtml(path)}">Photo ${index + 1}</button>`).join('')}
            ${job.billPath ? `<button class="btn btn-small btn-light" data-action="open-document" data-path="${escHtml(job.billPath)}">Bill</button>` : ''}
          </div></td>
          <td><span class="pill ${['Completed', 'Closed'].includes(job.status) ? 'green' : 'yellow'}">${escHtml(job.status)}</span></td>
          <td><div class="quick-actions">
            ${!job.requestDecision || job.requestDecision === 'pending' ? `
              <button class="btn btn-small btn-primary" data-action="accept-request" data-job-id="${escHtml(job.id)}">Accept</button>
              <button class="btn btn-small btn-danger" data-action="reject-request" data-job-id="${escHtml(job.id)}">Reject</button>
            ` : `<span class="muted">Request ${escHtml(job.requestDecision)}</span>`}
            <button class="btn btn-small btn-dark" data-action="edit-job" data-job-id="${escHtml(job.id)}">Open</button>
            <button class="btn btn-small btn-dark" data-action="whatsapp-job" data-job-id="${escHtml(job.id)}">WhatsApp Update</button>
            <button class="btn btn-small btn-light" data-action="copy-whatsapp-update" data-job-id="${escHtml(job.id)}">Copy Update</button>
          </div></td>
        </tr>
      `).join('')}</tbody></table></div>`
    : '<div class="empty">No online customer requests yet.</div>';
}

async function openCustomerDocument(path) {
  const { data, error } = await supabaseClient.storage
    .from('service-documents')
    .createSignedUrl(path, 120);
  if (error) {
    showMessage(`Could not open document: ${error.message}`, 'error');
    return;
  }
  window.open(data.signedUrl, '_blank', 'noopener');
}

function renderJobs() {
  const search = (document.getElementById('jobSearch')?.value || '').toLowerCase();
  const status = document.getElementById('statusFilter')?.value || '';

  let jobs = state.jobs.map(normalizeJob);
  jobs = jobs.filter(job => (!status || job.status === status));
  jobs = jobs.filter(job => [job.id, job.customerName, job.phone, job.address, job.brandModel, job.issue].join(' ').toLowerCase().includes(search));

  const table = document.getElementById('jobsTable');
  if (!table) return;

  table.innerHTML = jobs.length
    ? `<div class="table-wrap"><table><thead><tr><th>Job / Customer</th><th>Machine / Issue</th><th>Technician / Visit</th><th>Status</th><th>Balance</th><th>Actions</th></tr></thead><tbody>${jobs.map(job => `
        <tr>
          <td><b>${escHtml(job.id)}</b><br>${escHtml(job.customerName)}<br><span class="muted">${escHtml(job.phone)}</span><br><button class="btn btn-small btn-light" data-action="history" data-phone="${escHtml(job.phone)}" data-name="${escHtml(job.customerName)}">History</button></td>
          <td>${escHtml(job.machineType)}<br><span class="muted">${escHtml(job.brandModel || '')}</span><br>${escHtml(job.issue || '')}</td>
          <td>${escHtml(job.technician || 'Not assigned')}<br><span class="muted">${escHtml(formatDate(job.visitDate))}</span></td>
          <td><span class="pill ${['Completed', 'Closed'].includes(job.status) ? 'green' : ['Payment Pending', 'Waiting for Spare Parts'].includes(job.status) ? 'yellow' : 'red'}">${escHtml(job.status || 'New Request')}</span></td>
          <td><b>${money(job.balance)}</b><br><span class="muted">${escHtml(job.paymentStatus || '')}</span></td>
          <td>
            <div class="quick-actions">
              <button class="btn btn-small btn-primary" data-action="edit-job" data-job-id="${escHtml(job.id)}">Edit</button>
              <button class="btn btn-small btn-dark" data-action="whatsapp-job" data-job-id="${escHtml(job.id)}">WhatsApp Update</button>
              <button class="btn btn-small btn-light" data-action="copy-whatsapp-update" data-job-id="${escHtml(job.id)}">Copy Update</button>
            </div>
          </td>
        </tr>
      `).join('')}</tbody></table></div>`
    : '<div class="empty">No matching service jobs.</div>';
}

function getJobPayments(jobId) {
  return state.payments.filter(payment => payment.jobId === jobId || payment.customerName === jobId);
}

function renderHistory() {
  const search = (document.getElementById('historySearch')?.value || '').trim().toLowerCase();
  const selectedDate = document.getElementById('historyDate')?.value || '';

  let jobs = state.jobs.slice().reverse();

  jobs = jobs.filter(job => {
    const jobDate = job.visitDate || job.createdAt || '';
    const haystack = [job.customerName, job.phone, job.issue, job.machineType, job.brandModel, job.technician, job.id].join(' ').toLowerCase();
    const matchesText = !search || haystack.includes(search);
    const matchesDate = !selectedDate || String(jobDate).slice(0, 10) === selectedDate;
    return matchesText && matchesDate;
  });

  const table = document.getElementById('historyTable');
  if (!table) return;

  table.innerHTML = jobs.length
    ? `<div class="table-wrap"><table><thead><tr><th>Customer</th><th>Service Details</th><th>Date</th><th>Payment</th><th>Status</th></tr></thead><tbody>${jobs.map(job => {
        const jobPayments = state.payments.filter(payment => payment.jobId === job.id);
        const paymentSummary = jobPayments.length
          ? jobPayments.map(payment => `${formatDate(payment.date)} · ${payment.method} · ${money(payment.amount)}`).join('<br>')
          : 'No payment recorded';
        const balance = Number(job.serviceCharge || 0) + Number(job.partsCost || 0) - Number(job.amountPaid || 0);
        return `
          <tr>
            <td><b>${escHtml(job.customerName || 'Unknown')}</b><br><span class="muted">${escHtml(job.phone || 'No phone')}</span></td>
            <td>${escHtml(job.machineType || 'N/A')}<br><span class="muted">${escHtml(job.issue || 'No issue')}</span><br>${escHtml(job.brandModel || '')}</td>
            <td>${formatDate(job.visitDate || job.createdAt)}<br><span class="muted">${escHtml(job.technician || 'Not assigned')}</span></td>
            <td>${money(Number(job.amountPaid || 0))} paid<br><span class="muted">Balance ${money(Math.max(0, balance))}</span><br>${paymentSummary}</td>
            <td><span class="pill ${['Completed', 'Closed'].includes(job.status) ? 'green' : ['Payment Pending', 'Waiting for Spare Parts'].includes(job.status) ? 'yellow' : 'red'}">${escHtml(job.status || 'New Request')}</span></td>
          </tr>
        `;
      }).join('')}</tbody></table></div>`
    : '<div class="empty">No service history found. Try a customer name or date.</div>';
}

function renderInventory() {
  const query = (document.getElementById('inventorySearch')?.value || '').toLowerCase();
  const items = state.inventory.filter(item => [item.itemName, item.id].join(' ').toLowerCase().includes(query));

  const table = document.getElementById('inventoryTable');
  if (!table) return;

  table.innerHTML = items.length
    ? `<div class="table-wrap"><table><thead><tr><th>Item</th><th>Mechanic Price</th><th>Customer Price</th><th>Actions</th></tr></thead><tbody>${items.map(item => `
        <tr>
          <td><b>${escHtml(item.itemName)}</b></td>
          <td>${money(item.mechanicPrice ?? item.unitCost)}</td>
          <td>${money(item.customerPrice ?? item.sellingPrice)}</td>
          <td><button class="btn btn-small btn-primary" data-action="edit-inventory" data-item-id="${escHtml(item.id)}">Edit</button></td>
        </tr>
      `).join('')}</tbody></table></div>`
    : '<div class="empty">No inventory items yet.</div>';
}

function renderPayments() {
  const totalCollected = state.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  const dueTotal = state.jobs.reduce((sum, job) => sum + Number(getJobBalance(job).balance || 0), 0);

  const statsHtml = `
    <div class="stat"><div class="label">Payments Recorded</div><div class="value">${state.payments.length}</div><div class="hint">Payment entries</div></div>
    <div class="stat"><div class="label">Amount Collected</div><div class="value">${money(totalCollected)}</div><div class="hint">From payment log</div></div>
    <div class="stat"><div class="label">Outstanding</div><div class="value">${money(dueTotal)}</div><div class="hint">Across service jobs</div></div>
    <div class="stat"><div class="label">Jobs With Balance</div><div class="value">${state.jobs.filter(job => Number(getJobBalance(job).balance) > 0).length}</div><div class="hint">Need collection</div></div>
  `;
  document.getElementById('paymentStats').innerHTML = statsHtml;

  document.getElementById('paymentsTable').innerHTML = state.payments.length
    ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Payment ID</th><th>Customer</th><th>Job ID</th><th>Method</th><th>Amount</th><th>Notes</th></tr></thead><tbody>${state.payments.map(payment => `
        <tr>
          <td>${formatDate(payment.date)}</td>
          <td>${escHtml(payment.id)}</td>
          <td>${escHtml(payment.customerName)}<br>${escHtml(payment.phone || '')}</td>
          <td>${escHtml(payment.jobId || '—')}</td>
          <td>${escHtml(payment.method || '')}</td>
          <td><b>${money(payment.amount)}</b></td>
          <td>${escHtml(payment.notes || '')}</td>
        </tr>
      `).join('')}</tbody></table></div>`
    : '<div class="empty">No payments recorded yet.</div>';

  const dueJobs = state.jobs.filter(job => Number(getJobBalance(job).balance) > 0);
  document.getElementById('balancesTable').innerHTML = dueJobs.length
    ? `<div class="table-wrap"><table><thead><tr><th>Job</th><th>Customer</th><th>Phone</th><th>Total</th><th>Paid</th><th>Balance</th><th></th></tr></thead><tbody>${dueJobs.map(job => `
        <tr>
          <td>${escHtml(job.id)}</td>
          <td>${escHtml(job.customerName)}</td>
          <td>${escHtml(job.phone)}</td>
          <td>${money(Number(job.serviceCharge || 0) + Number(job.partsCost || 0))}</td>
          <td>${money(job.amountPaid)}</td>
          <td><b>${money(getJobBalance(job).balance)}</b></td>
          <td><button class="btn btn-small btn-primary" data-action="quick-payment" data-job-id="${escHtml(job.id)}">Add Payment</button></td>
        </tr>
      `).join('')}</tbody></table></div>`
    : '<div class="empty">No outstanding balances.</div>';
}

function renderReports() {
  const jobs = state.jobs.map(normalizeJob);
  const byStatus = {};
  DEFAULT_STATUS.forEach(status => { byStatus[status] = jobs.filter(job => job.status === status).length; });
  const totalCollected = state.payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const dueTotal = jobs.reduce((sum, job) => sum + Number(job.balance || 0), 0);
  const parts = state.inventory.length;

  const reportHtml = `
    <div class="stats-grid">
      <div class="stat"><div class="label">Total Service Jobs</div><div class="value">${jobs.length}</div><div class="hint">All recorded jobs</div></div>
      <div class="stat"><div class="label">Payments Logged</div><div class="value">${money(totalCollected)}</div><div class="hint">Collected through payment entries</div></div>
      <div class="stat"><div class="label">Outstanding Balance</div><div class="value">${money(dueTotal)}</div><div class="hint">Open balances</div></div>
      <div class="stat"><div class="label">Inventory Items</div><div class="value">${parts}</div><div class="hint">Distinct item records</div></div>
    </div>

    <div class="panel">
      <h3>Jobs by Status</h3>
      <div class="table-wrap"><table><thead><tr><th>Status</th><th>Count</th></tr></thead><tbody>${DEFAULT_STATUS.map(status => `
        <tr><td><span class="pill ${['Completed', 'Closed'].includes(status) ? 'green' : ['Payment Pending', 'Waiting for Spare Parts'].includes(status) ? 'yellow' : 'red'}">${escHtml(status)}</span></td><td><b>${byStatus[status]}</b></td></tr>
      `).join('')}</tbody></table></div>
    </div>

    <div class="panel">
      <h3>Service Job Financial Summary</h3>
      <div class="table-wrap"><table><thead><tr><th>Service Charges</th><th>Parts Cost</th><th>Total Billed</th><th>Amount Paid on Jobs</th><th>Balance</th></tr></thead><tbody>
        <tr>
          <td>${money(jobs.reduce((sum, job) => sum + Number(job.serviceCharge || 0), 0))}</td>
          <td>${money(jobs.reduce((sum, job) => sum + Number(job.partsCost || 0), 0))}</td>
          <td>${money(jobs.reduce((sum, job) => sum + Number(job.serviceCharge || 0) + Number(job.partsCost || 0), 0))}</td>
          <td>${money(jobs.reduce((sum, job) => sum + Number(job.amountPaid || 0), 0))}</td>
          <td>${money(dueTotal)}</td>
        </tr>
      </tbody></table></div>
    </div>
  `;

  document.getElementById('reportContent').innerHTML = reportHtml;
}

function renderTechnicianOptions() {
  const select = document.getElementById('technicianSelect');
  if (!select) return;
  const current = select.value || '';
  renderTechnicianOptionsFor(select, current);
}

function renderTechnicianOptionsFor(select, selectedName = '') {
  if (!select) return;
  const current = selectedName || select.value || '';
  const names = state.technicians.slice();
  const isInactive = current && !names.includes(current);
  if (isInactive) names.push(current);
  select.innerHTML = '<option value="">Not assigned</option>' + names
    .map(name => `<option value="${escHtml(name)}">${isInactive && name === current ? 'Inactive: ' : ''}${escHtml(name)}</option>`)
    .join('');
  select.value = current;
}

function renderTechnicianList() {
  const list = document.getElementById('technicianList');
  if (!list) return;
  list.innerHTML = state.technicians.length
    ? state.technicians.map(name => `
        <div class="technician-row">
          <span>${escHtml(name)}</span>
          <button class="btn btn-small btn-danger" type="button" data-action="remove-technician" data-technician="${escHtml(name)}">Remove</button>
        </div>
      `).join('')
    : '<div class="empty">No technicians added yet.</div>';
}

function renderPaymentJobOptions() {
  const select = document.getElementById('paymentJob');
  if (!select) return;
  const current = select.value || '';
  select.innerHTML = '<option value="">Not linked to a job</option>' + state.jobs.map(job => {
    const summary = getJobBalance(job);
    return `<option value="${escHtml(job.id)}">${escHtml(job.id)} — ${escHtml(job.customerName)} (${money(summary.balance)} due)</option>`;
  }).join('');
  if (state.jobs.some(job => job.id === current)) select.value = current;
}

function openJobForm(jobId = null) {
  const form = document.getElementById('jobForm');
  if (form) form.reset();
  const existingJob = jobId ? state.jobs.find(item => item.id === jobId) : null;
  renderTechnicianOptionsFor(document.getElementById('technicianSelect'), existingJob?.technician || '');
  document.getElementById('jobFormTitle').textContent = jobId ? 'Edit Service Job' : 'New Service Request';
  document.getElementById('jobId').value = jobId || '';
  document.getElementById('serviceCharge').value = 0;
  document.getElementById('partsCost').value = 0;
  document.getElementById('amountPaid').value = 0;
  document.getElementById('status').value = 'New Request';

  if (jobId) {
    const job = existingJob;
    if (!job) return;
    document.getElementById('customerName').value = job.customerName || '';
    document.getElementById('phone').value = job.phone || '';
    document.getElementById('machineType').value = job.machineType || '';
    document.getElementById('brandModel').value = job.brandModel || '';
    document.getElementById('technicianSelect').value = job.technician || '';
    document.getElementById('visitDate').value = job.visitDate || '';
    document.getElementById('address').value = job.address || '';
    document.getElementById('issue').value = job.issue || '';
    document.getElementById('status').value = job.status || 'New Request';
    document.getElementById('serviceCharge').value = job.serviceCharge || 0;
    document.getElementById('partsCost').value = job.partsCost || 0;
    document.getElementById('amountPaid').value = job.amountPaid || 0;
    document.getElementById('notes').value = job.notes || '';
  }

  setPage('jobform');
}

function openInventoryForm(itemId = null) {
  const form = document.getElementById('inventoryForm');
  if (form) form.reset();
  document.getElementById('inventoryId').value = itemId || '';
  if (itemId) {
    const item = state.inventory.find(entry => entry.id === itemId);
    if (!item) return;
    document.getElementById('itemName').value = item.itemName || '';
    document.getElementById('mechanicPrice').value = item.mechanicPrice ?? item.unitCost ?? 0;
    document.getElementById('customerPrice').value = item.customerPrice ?? item.sellingPrice ?? 0;
  }
  setPage('inventoryform');
}

function openPaymentForm(jobId = null) {
  const form = document.getElementById('paymentForm');
  if (form) form.reset();
  document.getElementById('paymentDate').value = new Date().toISOString().slice(0, 10);
  renderPaymentJobOptions();
  if (jobId) {
    document.getElementById('paymentJob').value = jobId;
    const job = state.jobs.find(item => item.id === jobId);
    if (job) {
      document.getElementById('paymentCustomer').value = job.customerName || '';
      document.getElementById('paymentPhone').value = job.phone || '';
    }
  }
  setPage('paymentform');
}

function submitJob(event) {
  event.preventDefault();
  const existingJob = state.jobs.find(job => job.id === document.getElementById('jobId').value);
  const phone = document.getElementById('phone').value.trim();
  const issue = document.getElementById('issue').value.trim();
  if (!/^\d{10}$/.test(phone)) {
    showMessage('Enter a valid 10-digit mobile number.', 'error');
    return;
  }
  if (/\p{N}/u.test(issue)) {
    showMessage('Describe the complaint using words only; numbers are not accepted.', 'error');
    return;
  }
  const payload = {
    ...(existingJob || {}),
    id: document.getElementById('jobId').value,
    customerName: document.getElementById('customerName').value.trim(),
    phone,
    address: document.getElementById('address').value.trim(),
    machineType: document.getElementById('machineType').value,
    brandModel: document.getElementById('brandModel').value.trim(),
    technician: document.getElementById('technicianSelect').value,
    visitDate: document.getElementById('visitDate').value,
    issue,
    status: document.getElementById('status').value,
    serviceCharge: Number(document.getElementById('serviceCharge').value || 0),
    partsCost: Number(document.getElementById('partsCost').value || 0),
    amountPaid: Number(document.getElementById('amountPaid').value || 0),
    notes: document.getElementById('notes').value.trim(),
    createdAt: document.getElementById('jobId').value ? (state.jobs.find(job => job.id === document.getElementById('jobId').value)?.createdAt || new Date().toISOString()) : new Date().toISOString()
  };

  void (async () => {
    try {
      const isNew = !payload.id;
      payload.id = await saveSharedJob(payload, isNew);
      const index = state.jobs.findIndex(job => job.id === payload.id);
      if (index >= 0) state.jobs[index] = { ...state.jobs[index], ...payload };
      else state.jobs.push(payload);
      saveData();
      renderAll();
      showMessage('Service saved successfully.', 'success');
      setPage('jobs');
    } catch (error) {
      console.error('Failed to save shared service job.', error);
      showMessage(`Could not save service job: ${error.message}`, 'error');
    }
  })();
}

async function saveSharedJob(job, isNew = false) {
  if (isNew) {
    const { data, error } = await supabaseClient.rpc('create_staff_service_job', { p_job_data: job });
    if (error) throw error;
    return data;
  }

  const { error } = await supabaseClient
    .from('service_jobs')
    .update({
      job_data: job,
      status: job.status || 'New Request',
      updated_at: new Date().toISOString()
    })
    .eq('id', job.id);
  if (error) throw error;
  return job.id;
}

async function decideCustomerRequest(jobId, decision) {
  const job = state.jobs.find(item => item.id === jobId);
  if (!job || !job.customerRequest) return;
  if (decision === 'rejected' && !window.confirm(`Reject service request ${jobId}?`)) return;

  const updatedJob = {
    ...job,
    requestDecision: decision,
    status: decision === 'rejected' ? 'Rejected' : job.status
  };
  try {
    await saveSharedJob(updatedJob);
    Object.assign(job, updatedJob);
    renderAll();
    showMessage(`Request ${jobId} ${decision}. The customer can see the update by tracking their request ID.`, 'success');
  } catch (error) {
    console.error(`Failed to ${decision} customer request.`, error);
    showMessage(`Could not ${decision} request: ${error.message}`, 'error');
  }
}

function submitInventory(event) {
  event.preventDefault();
  const itemId = document.getElementById('inventoryId').value || safeId('INV');
  const payload = {
    id: itemId,
    itemName: document.getElementById('itemName').value.trim(),
    mechanicPrice: Number(document.getElementById('mechanicPrice').value || 0),
    customerPrice: Number(document.getElementById('customerPrice').value || 0),
    updatedAt: new Date().toISOString()
  };

  const index = state.inventory.findIndex(item => item.id === itemId);
  if (index >= 0) state.inventory[index] = payload;
  else state.inventory.push(payload);

  saveData();
  renderAll();
  showMessage('Inventory item saved.', 'success');
  setPage('inventory');
}

function submitPayment(event) {
  event.preventDefault();
  const jobId = document.getElementById('paymentJob').value;
  const amount = Number(document.getElementById('paymentAmount').value || 0);
  if (!amount || amount <= 0) {
    showMessage('Please enter a valid payment amount.', 'error');
    return;
  }

  const payment = {
    id: safeId('PAY'),
    jobId: jobId || '',
    customerName: document.getElementById('paymentCustomer').value.trim(),
    phone: document.getElementById('paymentPhone').value.trim(),
    amount,
    method: document.getElementById('paymentMethod').value,
    date: document.getElementById('paymentDate').value || new Date().toISOString().slice(0, 10),
    notes: document.getElementById('paymentNotes').value.trim()
  };

  void (async () => {
    try {
      if (jobId) {
        const selected = state.jobs.find(job => job.id === jobId);
        if (selected) {
          const updatedJob = { ...selected, amountPaid: Number(selected.amountPaid || 0) + amount };
          await saveSharedJob(updatedJob);
          Object.assign(selected, updatedJob);
        }
      }
      state.payments.push(payment);
      saveData();
      renderAll();
      showMessage('Payment recorded successfully.', 'success');
      setPage('payments');
    } catch (error) {
      console.error('Failed to save payment to the shared service job.', error);
      showMessage(`Could not save payment: ${error.message}`, 'error');
    }
  })();
}

function saveBusinessName() {
  state.businessName = document.getElementById('businessName').value.trim() || 'Sahana Sewings';
  saveData();
  updateBusinessNameDisplay();
  renderAll();
  showMessage('Business name updated.', 'success');
}

async function addTechnician(event) {
  event.preventDefault();
  const input = document.getElementById('technicianNameInput');
  const name = input.value.trim();
  if (!name) return;
  if (state.technicians.some(technician => technician.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    showMessage('That technician is already in the list.', 'error');
    return;
  }

  const { data, error } = await supabaseClient
    .from('technicians')
    .insert({ name })
    .select('name')
    .single();
  if (error) {
    console.error('Failed to add technician.', error);
    showMessage(`Could not add technician: ${error.message}`, 'error');
    return;
  }

  state.technicians.push(data.name);
  state.technicians.sort((a, b) => a.localeCompare(b));
  input.value = '';
  renderTechnicianOptions();
  renderTechnicianList();
  showMessage('Technician added to the shared list.', 'success');
}

async function removeTechnician(name) {
  if (!window.confirm(`Remove ${name} from the technician list? Existing job records will keep the assigned name.`)) return;

  const { error } = await supabaseClient
    .from('technicians')
    .delete()
    .eq('name', name);
  if (error) {
    console.error('Failed to remove technician.', error);
    showMessage(`Could not remove technician: ${error.message}`, 'error');
    return;
  }

  state.technicians = state.technicians.filter(technician => technician !== name);
  renderTechnicianOptions();
  renderTechnicianList();
  showMessage('Technician removed. Existing job records are unchanged.', 'success');
}

function handleTechnicianRemoval(button) {
  void removeTechnician(button.dataset.technician).catch(error => {
    console.error('Failed to remove technician.', error);
    showMessage(`Could not remove technician: ${error.message}`, 'error');
  });
}

async function deleteJob(jobId) {
  const { error } = await supabaseClient.from('service_jobs').delete().eq('id', jobId);
  if (error) {
    showMessage(`Could not delete service job: ${error.message}`, 'error');
    return;
  }
  state.jobs = state.jobs.filter(job => job.id !== jobId);
  saveData();
  renderAll();
  showMessage('Job deleted.', 'success');
}

function deleteInventory(itemId) {
  state.inventory = state.inventory.filter(item => item.id !== itemId);
  saveData();
  renderAll();
  showMessage('Inventory item deleted.', 'success');
}

function formatWhatsAppJobMessage(job) {
  const machine = [job.machineType, job.brandModel].filter(Boolean).join(' ');
  const serviceCharge = Number(job.serviceCharge || 0);
  const partsCost = Number(job.partsCost || 0);
  const amountPaid = Number(job.amountPaid || 0);
  const total = serviceCharge + partsCost;
  const balance = Math.max(0, total - amountPaid);
  const isComplete = ['Completed', 'Closed'].includes(job.status);
  const title = isComplete ? 'SERVICE COMPLETION REPORT' : 'SERVICE JOB CARD';
  const lines = [
    '================================',
    `*${state.businessName || 'Sahana Sewings'}*`,
    `*${title}*`,
    '================================'
  ];

  if (job.id) lines.push(`*Job ID:* ${job.id}`);
  lines.push(
    `*Customer:* ${job.customerName || ''}`,
    `*Phone:* ${job.phone || ''}`,
    `*Machine:* ${machine}`,
    `*Issue:* ${job.issue || ''}`,
    `*Address:* ${job.address || ''}`,
    `*Technician:* ${job.technician || 'Not assigned'}`,
    `*Visit:* ${job.visitDate ? formatDate(job.visitDate) : 'To be confirmed'}`,
    `*Status:* ${job.status || ''}`,
    ...(job.id && state.customerPortalUrl
      ? [`*Track request:* ${getCustomerTrackingUrl(job.id)}`]
      : []),
    '--------------------------------',
    `*Service Charge:* ${money(serviceCharge)}`,
    `*Parts Cost:* ${money(partsCost)}`,
    `*Total Amount:* ${money(total)}`,
    `*Amount Paid:* ${money(amountPaid)}`,
    `*Balance Due:* ${money(balance)}`,
    '================================',
    isComplete
      ? (balance > 0 ? '*Please pay the balance due. Thank you!*' : '*Payment complete. Thank you!*')
      : '*Thank you for choosing us!*',
    '================================',
    '_Parts cost, if any, will be assessed separately after the service inspection._',
    '_Terms & Conditions apply. Please contact us for details._'
  );

  return lines.join('\n');
}

function shareJobWhatsApp() {
  const payload = {
    id: document.getElementById('jobId').value,
    customerName: document.getElementById('customerName').value.trim(),
    phone: document.getElementById('phone').value.trim(),
    machineType: document.getElementById('machineType').value,
    brandModel: document.getElementById('brandModel').value.trim(),
    technician: document.getElementById('technicianSelect').value,
    visitDate: document.getElementById('visitDate').value,
    issue: document.getElementById('issue').value.trim(),
    status: document.getElementById('status').value,
    address: document.getElementById('address').value.trim(),
    serviceCharge: document.getElementById('serviceCharge').value,
    partsCost: document.getElementById('partsCost').value,
    amountPaid: document.getElementById('amountPaid').value
  };

  openWhatsAppMessage(payload, formatWhatsAppJobMessage(payload));
}

function whatsappJob(jobId) {
  const job = state.jobs.find(item => item.id === jobId);
  if (!job) return;
  if (!state.customerPortalUrl) {
    showMessage('Set the customer portal URL in Settings before sharing a tracking update.', 'error');
    return;
  }
  openWhatsAppMessage(job, createWhatsAppUpdateMessage(job));
}

function createWhatsAppUpdateMessage(job) {
  const trackingLink = state.customerPortalUrl ? getCustomerTrackingUrl(job.id) : '';
  const statusText = `${job.status || 'New Request'} / ${STATUS_TAMIL[job.status] || 'புதுப்பிப்பு இல்லை'}`;
  const decisionText = job.requestDecision === 'accepted'
    ? 'Accepted / ஏற்கப்பட்டது'
    : job.requestDecision === 'rejected'
      ? 'Rejected / நிராகரிக்கப்பட்டது'
      : 'Awaiting review / பரிசீலனையில் உள்ளது';
  const text = [
    `*${state.businessName || 'Sahana Sewings'} - Service Update / சேவை நிலை புதுப்பிப்பு*`,
    `*Job ID / கோரிக்கை எண்:* ${job.id}`,
    `*Name / பெயர்:* ${job.customerName || ''}`,
    ...(job.requestDecision ? [`*Request decision / கோரிக்கை முடிவு:* ${decisionText}`] : []),
    `*Status / நிலை:* ${statusText}`,
    `*Technician / தொழில்நுட்ப நிபுணர்:* ${job.technician || 'Not assigned / ஒதுக்கப்படவில்லை'}`,
    ...(job.technician && job.visitDate ? [`*Visit date / வருகை தேதி:* ${formatDate(job.visitDate)}`] : []),
    ...(trackingLink ? [`*Track your request / கோரிக்கையைப் பார்க்க:* ${trackingLink}`] : []),
    '',
    'Thank you for choosing Sahana Sewings. / சஹானா ஸீவிங்ஸைத் தேர்ந்தெடுத்ததற்கு நன்றி.'
  ].join('\n');
  return text;
}

async function copyWhatsAppUpdate(jobId) {
  const job = state.jobs.find(item => item.id === jobId);
  if (!job) return;
  if (!state.customerPortalUrl) {
    showMessage('Set the customer portal URL in Settings before copying a tracking update.', 'error');
    return;
  }
  try {
    await navigator.clipboard.writeText(createWhatsAppUpdateMessage(job));
    showMessage('Update copied. If WhatsApp is unavailable for this number, paste it into your manual SMS or other contact method.', 'success');
  } catch (error) {
    console.error('Could not copy the WhatsApp update.', error);
    showMessage(`Could not copy the update: ${error.message}`, 'error');
  }
}

function getCustomerTrackingUrl(jobId) {
  const url = new URL(state.customerPortalUrl);
  url.searchParams.set('requestId', jobId);
  return url.toString();
}

function openWhatsAppMessage(job, text) {
  const phone = String(job.phone || '').replace(/\D/g, '');
  if (!/^\d{10}$/.test(phone)) {
    showMessage('Enter a valid 10-digit customer phone number before opening WhatsApp.', 'error');
    return;
  }
  const whatsappUrl = `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;
  window.open(whatsappUrl, '_blank', 'noopener');
  showMessage('WhatsApp will open for this customer. Review the message and tap Send. If the number is not registered on WhatsApp, WhatsApp will show that; send the update manually instead.', 'success');
}

function exportData() {
  const data = JSON.stringify(state, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'sahana-shop-backup.json';
  link.click();
  URL.revokeObjectURL(url);
  showMessage('Data exported successfully.', 'success');
}

function importData() {
  document.getElementById('importFileInput').click();
}

function handleImportedFile(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!parsed || !Array.isArray(parsed.jobs)) throw new Error('Invalid backup file.');
      const sharedTechnicians = state.technicians;
      const portalUrl = state.customerPortalUrl;
      Object.assign(state, parsed);
      state.technicians = sharedTechnicians;
      state.customerPortalUrl = portalUrl;
      saveData();
      renderAll();
      showMessage('Data imported successfully.', 'success');
    } catch (error) {
      showMessage('Import failed: invalid JSON backup file.', 'error');
    }
  };
  reader.readAsText(file);
}

function renderAll() {
  updateBusinessNameDisplay();
  renderDashboard();
  renderCustomerRequests();
  renderJobs();
  renderHistory();
  renderInventory();
  renderPayments();
  renderReports();
  renderTechnicianOptions();
  renderTechnicianList();
  renderPaymentJobOptions();
}

function handlePageAction(event) {
  const btn = event.target.closest('[data-action]');
  if (!btn) return;

  const action = btn.dataset.action;
  if (action === 'open-document') {
    void openCustomerDocument(btn.dataset.path);
    return;
  }
  if (action === 'accept-request' || action === 'reject-request') {
    void decideCustomerRequest(btn.dataset.jobId, action === 'accept-request' ? 'accepted' : 'rejected');
    return;
  }
  if (action === 'remove-technician') {
    handleTechnicianRemoval(btn);
    return;
  }
  if (action === 'copy-whatsapp-update') {
    void copyWhatsAppUpdate(btn.dataset.jobId);
    return;
  }
  if (action === 'new-job') openJobForm();
  if (action === 'edit-job') openJobForm(btn.dataset.jobId);
  if (action === 'history') {
    const phone = btn.dataset.phone || '';
    const name = btn.dataset.name || '';
    const historySearch = document.getElementById('historySearch');
    const historyDate = document.getElementById('historyDate');
    if (historySearch) historySearch.value = phone || name;
    if (historyDate) historyDate.value = '';
    setPage('history');
    renderHistory();
  }
  if (action === 'whatsapp-job') whatsappJob(btn.dataset.jobId);
  if (action === 'edit-inventory') openInventoryForm(btn.dataset.itemId);
  if (action === 'quick-payment') openPaymentForm(btn.dataset.jobId);
  if (action === 'back-jobs') setPage('jobs');
  if (action === 'back-inventory') setPage('inventory');
  if (action === 'back-payments') setPage('payments');
  if (action === 'open-inventory-form') openInventoryForm();
  if (action === 'open-payment-form') openPaymentForm();
}

function bindEvents() {
  document.querySelectorAll('[data-toggle-password]').forEach(toggle => {
    toggle.addEventListener('click', () => {
      const input = document.getElementById(toggle.dataset.togglePassword);
      const isVisible = input.type === 'text';
      input.type = isVisible ? 'password' : 'text';
      toggle.innerHTML = isVisible
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a15.7 15.7 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1 0 2-.2 2.9-.5"/></svg>';
      toggle.setAttribute('aria-label', isVisible ? 'Show password' : 'Hide password');
      toggle.setAttribute('title', isVisible ? 'Show password' : 'Hide password');
      toggle.setAttribute('aria-pressed', String(!isVisible));
    });
  });

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => setPage(btn.dataset.page));
  });

  const refreshBtn = document.getElementById('refreshBtn');
  if (refreshBtn) refreshBtn.addEventListener('click', () => {
    void loadSharedJobs().then(() => {
      renderAll();
      showMessage('Shared service requests refreshed.', 'success');
    }).catch(error => {
      console.error('Failed to refresh shared service requests.', error);
      showMessage(`Could not refresh shared service requests: ${error.message}`, 'error');
    });
  });

  const newJobBtn = document.getElementById('newJobBtn');
  if (newJobBtn) newJobBtn.addEventListener('click', () => openJobForm());

  const recordCallBtn = document.getElementById('recordCallBtn');
  if (recordCallBtn) recordCallBtn.addEventListener('click', () => openJobForm());

  const jobsNewServiceBtn = document.getElementById('jobsNewServiceBtn');
  if (jobsNewServiceBtn) jobsNewServiceBtn.addEventListener('click', () => openJobForm());

  const inventoryAddBtn = document.getElementById('inventoryAddBtn');
  if (inventoryAddBtn) inventoryAddBtn.addEventListener('click', () => openInventoryForm());

  const paymentAddBtn = document.getElementById('paymentAddBtn');
  if (paymentAddBtn) paymentAddBtn.addEventListener('click', () => openPaymentForm());

  const printBtn = document.getElementById('printBtn');
  if (printBtn) printBtn.addEventListener('click', () => window.print());

  const backToJobsBtn = document.getElementById('backToJobsBtn');
  if (backToJobsBtn) backToJobsBtn.addEventListener('click', () => setPage('jobs'));

  const jobShareBtn = document.getElementById('jobShareBtn');
  if (jobShareBtn) jobShareBtn.addEventListener('click', shareJobWhatsApp);

  const jobSearch = document.getElementById('jobSearch');
  if (jobSearch) jobSearch.addEventListener('input', renderJobs);

  const statusFilter = document.getElementById('statusFilter');
  if (statusFilter) statusFilter.addEventListener('change', renderJobs);

  const historySearch = document.getElementById('historySearch');
  if (historySearch) historySearch.addEventListener('input', renderHistory);

  const historyDate = document.getElementById('historyDate');
  if (historyDate) historyDate.addEventListener('change', renderHistory);

  const inventorySearch = document.getElementById('inventorySearch');
  if (inventorySearch) inventorySearch.addEventListener('input', renderInventory);

  const jobForm = document.getElementById('jobForm');
  if (jobForm) jobForm.addEventListener('submit', submitJob);

  [document.getElementById('phone'), document.getElementById('paymentPhone')].forEach(input => {
    if (input) input.addEventListener('input', () => {
      input.value = input.value.replace(/\D/g, '').slice(0, 10);
    });
  });

  const issueInput = document.getElementById('issue');
  if (issueInput) issueInput.addEventListener('input', () => {
    issueInput.value = issueInput.value.replace(/\p{N}/gu, '');
  });

  const inventoryForm = document.getElementById('inventoryForm');
  if (inventoryForm) inventoryForm.addEventListener('submit', submitInventory);

  const paymentForm = document.getElementById('paymentForm');
  if (paymentForm) paymentForm.addEventListener('submit', submitPayment);

  const saveBusinessNameBtn = document.getElementById('saveBusinessNameBtn');
  if (saveBusinessNameBtn) saveBusinessNameBtn.addEventListener('click', saveBusinessName);

  const saveCustomerPortalUrlBtn = document.getElementById('saveCustomerPortalUrlBtn');
  if (saveCustomerPortalUrlBtn) saveCustomerPortalUrlBtn.addEventListener('click', saveCustomerPortalUrl);

  const enablePushNotificationsBtn = document.getElementById('enablePushNotificationsBtn');
  if (enablePushNotificationsBtn) enablePushNotificationsBtn.addEventListener('click', () => {
    enablePushNotifications().catch(error => {
      console.error('Could not enable push notifications.', error);
      showMessage(`Could not enable notifications: ${error.message}`, 'error');
    });
  });

  const disablePushNotificationsBtn = document.getElementById('disablePushNotificationsBtn');
  if (disablePushNotificationsBtn) disablePushNotificationsBtn.addEventListener('click', () => {
    disablePushNotifications().catch(error => {
      console.error('Could not disable push notifications.', error);
      showMessage(`Could not disable notifications: ${error.message}`, 'error');
    });
  });

  const technicianForm = document.getElementById('technicianForm');
  if (technicianForm) technicianForm.addEventListener('submit', event => {
    void addTechnician(event).catch(error => {
      console.error('Failed to add technician.', error);
      showMessage(`Could not add technician: ${error.message}`, 'error');
    });
  });

  const exportDataBtn = document.getElementById('exportDataBtn');
  if (exportDataBtn) exportDataBtn.addEventListener('click', exportData);

  const importDataBtn = document.getElementById('importDataBtn');
  if (importDataBtn) importDataBtn.addEventListener('click', importData);

  const clearAllDataBtn = document.getElementById('clearAllDataBtn');
  if (clearAllDataBtn) clearAllDataBtn.addEventListener('click', openClearDataDialog);

  const clearDataForm = document.getElementById('clearDataForm');
  if (clearDataForm) clearDataForm.addEventListener('submit', confirmClearAllData);

  const cancelClearDataBtn = document.getElementById('cancelClearDataBtn');
  if (cancelClearDataBtn) cancelClearDataBtn.addEventListener('click', cancelClearAllData);

  const importFileInput = document.getElementById('importFileInput');
  if (importFileInput) importFileInput.addEventListener('change', handleImportedFile);

  document.addEventListener('click', handlePageAction);

  const paymentJob = document.getElementById('paymentJob');
  if (paymentJob) paymentJob.addEventListener('change', () => {
    const jobId = paymentJob.value;
    const job = state.jobs.find(item => item.id === jobId);
    if (job) {
      const paymentCustomer = document.getElementById('paymentCustomer');
      const paymentPhone = document.getElementById('paymentPhone');
      if (paymentCustomer) paymentCustomer.value = job.customerName || '';
      if (paymentPhone) paymentPhone.value = job.phone || '';
    }
  });
}

function init() {
  loadData();
  bindEvents();
  initializeSharedApp().catch(error => {
    console.error('Failed to initialize shared manager app.', error);
    showAuthMessage(`Could not initialize manager access: ${error.message}`);
  });
}

window.addEventListener('DOMContentLoaded', init);
