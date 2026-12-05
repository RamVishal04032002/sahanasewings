const config = window.SAHANA_SUPABASE_CONFIG || {};
const supabaseReady = window.supabase && config.url && !config.url.startsWith('YOUR_') &&
  config.anonKey && !config.anonKey.startsWith('YOUR_');
const client = supabaseReady ? window.supabase.createClient(config.url, config.anonKey) : null;
const form = document.getElementById('requestForm');
const requestIdForm = document.getElementById('requestIdForm');
const message = document.getElementById('message');
let lastTrackingRequestId = '';
let lastTrackingData = null;
let lastTrackingType = '';
let language = 'en';

const translations = {
  en: {
    languageButton: 'Language: English',
    brandSubtitle: 'Service request and tracking',
    chooseAction: 'What would you like to do?',
    newRequest: 'Raise a New Request',
    trackExisting: 'Track an Existing Request',
    requestTitle: 'Raise a Service Request',
    requestIntro: 'Share your machine details and upload machine photos.',
    billRequirement: 'A purchase bill is required if you bought the machine from Sahana Sewings; otherwise it is optional.',
    back: '← Back',
    name: 'Name *',
    phone: 'Phone number *',
    phoneTitle: 'Enter exactly 10 digits',
    machineType: 'Machine type *',
    selectMachine: 'Select machine type',
    tailoringMachine: 'Tailoring Machine',
    umbrellaModel: 'Umbrella Model',
    industrialMachine: 'Power / Industrial Machine',
    embroideryMachine: 'Table-top / Embroidery',
    other: 'Other',
    brandModel: 'Brand / model',
    brandModelExample: 'e.g. Merritt, JACK F6',
    address: 'Address *',
    issue: 'Problem / complaint *',
    issueExample: 'Describe the issue using words',
    issueHelp: 'Please describe the issue in words; numbers are not accepted here.',
    purchasedFromSahana: 'Did you buy this machine from Sahana Sewings? *',
    yes: 'Yes',
    no: 'No',
    machinePhotos: 'Machine photos *',
    machinePhotosHelp: 'Upload one or more clear machine photos (up to 10 MB each).',
    purchaseBill: 'Purchase bill copy *',
    purchaseBillHelp: 'Required if you bought the machine from Sahana Sewings. Otherwise optional.',
    purchaseBillOptional: 'Purchase bill copy (optional)',
    purchaseBillRequiredHelp: 'Required to verify warranty eligibility (up to 10 MB).',
    purchaseBillOptionalHelp: 'Optional. Upload the bill if available (up to 10 MB).',
    submitRequest: 'Submit Service Request',
    trackByIdTitle: 'Already submitted? Track by Request ID',
    trackByIdHelp: 'Enter the request ID you received after submitting. For privacy, this lookup shows only the request status and last-updated time.',
    requestIdLabel: 'Request ID',
    requestIdExample: 'Example: Req48215',
    checkStatus: 'Check Status',
    checking: 'Checking...',
    submittedTitle: 'Request submitted',
    submittedHelp: 'Your service request is now with Sahana Sewings. Save this private tracking link to check updates.',
    trackThisRequest: 'Track this request',
    copyTrackingLink: 'Copy tracking link',
    privateLinkWarning: 'Anyone with this private link can view the request status. Do not share it publicly.',
    trackingTitle: 'Service Request Status',
    lastUpdated: 'Last updated',
    refreshStatus: 'Refresh status',
    backHome: '← Back to Home',
    footerHelp: 'For help with your service request, contact Sahana Sewings directly.',
    languageTitle: 'Choose your language',
    languageHelp: 'Select English or Tamil. You can change this any time using the button above.',
    enterRequestId: 'Enter a request ID in the format Req48215.',
    validPhone: 'Enter a valid 10-digit mobile number.',
    issueWordsOnly: 'Describe the complaint using words only; numbers are not accepted.',
    tryAgain: 'Please try again.',
    attachPhotoAndBill: 'Please attach at least one machine photo and the purchase bill.',
    attachPhoto: 'Please attach at least one machine photo.',
    photoFormat: 'Machine photos must be JPG, PNG, or WebP images.',
    billFormat: 'The bill copy must be a JPG, PNG, WebP image, or PDF.',
    uploading: 'Uploading and submitting...',
    copiedLink: 'Private tracking link copied.',
    submitFailed: 'Could not submit the request',
    checkFailed: 'Could not check this request ID.',
    refreshFailed: 'Could not refresh this service request.',
    notConfigured: 'The service portal is not configured yet. Please contact Sahana Sewings.',
    incompleteLink: 'The tracking link is incomplete.',
    couldNotLoad: 'Could not load this service request.',
    fileTooLarge: 'exceeds the 10 MB limit',
    invalidFile: 'is not an accepted image or PDF',
    noRequestFound: 'No request was found with that ID. Check it and try again.',
    privateRequestNotFound: 'We could not find that request. Check your private tracking link.',
    nameLabel: 'Name',
    machineLabel: 'Machine',
    issueLabel: 'Issue',
    decisionLabel: 'Request decision',
    statusLabel: 'Status',
    technicianLabel: 'Technician',
    visitDateLabel: 'Visit date',
    totalAmountLabel: 'Total amount',
    amountPaidLabel: 'Amount paid',
    balanceLabel: 'Balance due',
    newRequestStatus: 'New Request',
    accepted: 'Accepted',
    rejected: 'Rejected',
    awaitingReview: 'Awaiting review',
    updatedMessage: 'Update unavailable'
  },
  ta: {
    languageButton: 'மொழி: தமிழ்',
    brandSubtitle: 'சேவை கோரிக்கை மற்றும் கண்காணிப்பு',
    chooseAction: 'நீங்கள் என்ன செய்ய விரும்புகிறீர்கள்?',
    newRequest: 'புதிய கோரிக்கையைச் சமர்ப்பிக்கவும்',
    trackExisting: 'ஏற்கனவே உள்ள கோரிக்கையைக் கண்காணிக்கவும்',
    requestTitle: 'சேவை கோரிக்கையைச் சமர்ப்பிக்கவும்',
    requestIntro: 'உங்கள் இயந்திர விவரங்களை வழங்கி புகைப்படங்களைப் பதிவேற்றவும்.',
    billRequirement: 'சஹானா ஸீவிங்ஸில் இயந்திரம் வாங்கியிருந்தால் ரசீது கட்டாயம்; இல்லையெனில் விருப்பத்தேர்வு.',
    back: '← திரும்பு',
    name: 'பெயர் *',
    phone: 'தொலைபேசி எண் *',
    phoneTitle: '10 இலக்கங்களை மட்டும் உள்ளிடவும்',
    machineType: 'இயந்திர வகை *',
    selectMachine: 'இயந்திர வகையைத் தேர்ந்தெடுக்கவும்',
    tailoringMachine: 'தையல் இயந்திரம்',
    umbrellaModel: 'குடை மாடல்',
    industrialMachine: 'பவர் / தொழில்துறை இயந்திரம்',
    embroideryMachine: 'மேசை வகை / எம்பிராய்டரி',
    other: 'மற்றவை',
    brandModel: 'பிராண்ட் / மாடல்',
    brandModelExample: 'எ.கா. Merritt, JACK F6',
    address: 'முகவரி *',
    issue: 'பிரச்சினை / புகார் *',
    issueExample: 'பிரச்சினையை வார்த்தைகளில் விவரிக்கவும்',
    issueHelp: 'பிரச்சினையை வார்த்தைகளில் விவரிக்கவும்; எண்களை உள்ளிட வேண்டாம்.',
    purchasedFromSahana: 'இந்த இயந்திரத்தை சஹானா ஸீவிங்ஸில் வாங்கினீர்களா? *',
    yes: 'ஆம்',
    no: 'இல்லை',
    machinePhotos: 'இயந்திரப் புகைப்படங்கள் *',
    machinePhotosHelp: 'தெளிவான இயந்திரப் புகைப்படங்களைப் பதிவேற்றவும் (ஒவ்வொன்றும் அதிகபட்சம் 10 MB).',
    purchaseBill: 'வாங்கிய ரசீது நகல் *',
    purchaseBillHelp: 'சஹானா ஸீவிங்ஸில் வாங்கியிருந்தால் கட்டாயம்; இல்லையெனில் விருப்பத்தேர்வு.',
    purchaseBillOptional: 'வாங்கிய ரசீது நகல் (விருப்பத்தேர்வு)',
    purchaseBillRequiredHelp: 'உத்தரவாதத் தகுதியைச் சரிபார்க்க கட்டாயம் (அதிகபட்சம் 10 MB).',
    purchaseBillOptionalHelp: 'விருப்பத்தேர்வு. ரசீது இருந்தால் பதிவேற்றவும் (அதிகபட்சம் 10 MB).',
    submitRequest: 'சேவை கோரிக்கையைச் சமர்ப்பிக்கவும்',
    trackByIdTitle: 'ஏற்கனவே சமர்ப்பித்தீர்களா? கோரிக்கை எண்ணால் கண்காணிக்கவும்',
    trackByIdHelp: 'சமர்ப்பித்தபோது கிடைத்த கோரிக்கை எண்ணை உள்ளிடவும். தனியுரிமைக்காக, நிலை மற்றும் கடைசியாகப் புதுப்பிக்கப்பட்ட நேரம் மட்டுமே காட்டப்படும்.',
    requestIdLabel: 'கோரிக்கை எண்',
    requestIdExample: 'எடுத்துக்காட்டு: Req48215',
    checkStatus: 'நிலையைப் பார்க்கவும்',
    checking: 'சரிபார்க்கிறது...',
    submittedTitle: 'கோரிக்கை சமர்ப்பிக்கப்பட்டது',
    submittedHelp: 'உங்கள் சேவை கோரிக்கை சஹானா ஸீவிங்ஸைச் சென்றடைந்தது. புதுப்பிப்புகளைப் பார்க்க இந்தத் தனிப்பட்ட இணைப்பைச் சேமிக்கவும்.',
    trackThisRequest: 'இந்தக் கோரிக்கையைக் கண்காணிக்கவும்',
    copyTrackingLink: 'கண்காணிப்பு இணைப்பை நகலெடுக்கவும்',
    privateLinkWarning: 'இந்தத் தனிப்பட்ட இணைப்பைப் பெறுபவர்கள் கோரிக்கையின் நிலையைப் பார்க்கலாம். இதைப் பொதுவில் பகிர வேண்டாம்.',
    trackingTitle: 'சேவை கோரிக்கை நிலை',
    lastUpdated: 'கடைசியாகப் புதுப்பிக்கப்பட்டது',
    refreshStatus: 'நிலையைப் புதுப்பிக்கவும்',
    backHome: '← முகப்புக்குத் திரும்பு',
    footerHelp: 'சேவை கோரிக்கை உதவிக்கு சஹானா ஸீவிங்ஸை நேரடியாகத் தொடர்பு கொள்ளவும்.',
    languageTitle: 'உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்',
    languageHelp: 'ஆங்கிலம் அல்லது தமிழைத் தேர்ந்தெடுக்கவும். மேலே உள்ள பொத்தானைப் பயன்படுத்தி எப்போது வேண்டுமானாலும் மாற்றலாம்.',
    enterRequestId: 'Req48215 என்ற வடிவிலான கோரிக்கை எண்ணை உள்ளிடவும்.',
    validPhone: 'சரியான 10 இலக்க கைபேசி எண்ணை உள்ளிடவும்.',
    issueWordsOnly: 'புகாரை வார்த்தைகளில் மட்டும் விவரிக்கவும்; எண்கள் அனுமதிக்கப்படாது.',
    tryAgain: 'மீண்டும் முயற்சிக்கவும்.',
    attachPhotoAndBill: 'குறைந்தது ஒரு இயந்திரப் புகைப்படத்தையும் வாங்கிய ரசீதையும் இணைக்கவும்.',
    attachPhoto: 'குறைந்தது ஒரு இயந்திரப் புகைப்படத்தை இணைக்கவும்.',
    photoFormat: 'இயந்திரப் புகைப்படங்கள் JPG, PNG அல்லது WebP வடிவில் இருக்க வேண்டும்.',
    billFormat: 'ரசீது JPG, PNG, WebP படம் அல்லது PDF ஆக இருக்க வேண்டும்.',
    uploading: 'பதிவேற்றி சமர்ப்பிக்கிறது...',
    copiedLink: 'தனிப்பட்ட கண்காணிப்பு இணைப்பு நகலெடுக்கப்பட்டது.',
    submitFailed: 'கோரிக்கையைச் சமர்ப்பிக்க முடியவில்லை',
    checkFailed: 'இந்தக் கோரிக்கை எண்ணைச் சரிபார்க்க முடியவில்லை.',
    refreshFailed: 'இந்த சேவை கோரிக்கையைப் புதுப்பிக்க முடியவில்லை.',
    notConfigured: 'சேவை போர்டல் இன்னும் அமைக்கப்படவில்லை. சஹானா ஸீவிங்ஸைத் தொடர்பு கொள்ளவும்.',
    incompleteLink: 'கண்காணிப்பு இணைப்பு முழுமையடையவில்லை.',
    couldNotLoad: 'இந்த சேவை கோரிக்கையை ஏற்ற முடியவில்லை.',
    fileTooLarge: '10 MB வரம்பை மீறுகிறது',
    invalidFile: 'ஏற்கப்படும் படம் அல்லது PDF கோப்பு அல்ல',
    noRequestFound: 'இந்த எண்ணில் கோரிக்கை இல்லை. எண்ணைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.',
    privateRequestNotFound: 'கோரிக்கையைக் கண்டறிய முடியவில்லை. தனிப்பட்ட கண்காணிப்பு இணைப்பைச் சரிபார்க்கவும்.',
    nameLabel: 'பெயர்',
    machineLabel: 'இயந்திரம்',
    issueLabel: 'பிரச்சினை',
    decisionLabel: 'கோரிக்கை முடிவு',
    statusLabel: 'நிலை',
    technicianLabel: 'தொழில்நுட்ப நிபுணர்',
    visitDateLabel: 'வருகை தேதி',
    totalAmountLabel: 'மொத்தத் தொகை',
    amountPaidLabel: 'செலுத்திய தொகை',
    balanceLabel: 'நிலுவைத் தொகை',
    newRequestStatus: 'புதிய கோரிக்கை',
    accepted: 'ஏற்கப்பட்டது',
    rejected: 'நிராகரிக்கப்பட்டது',
    awaitingReview: 'பரிசீலனையில் உள்ளது',
    updatedMessage: 'புதுப்பிப்பு இல்லை'
  }
};

function t(key) {
  return translations[language][key] || translations.en[key] || key;
}

function applyLanguage() {
  document.documentElement.lang = language;
  document.querySelectorAll('[data-i18n]').forEach(element => {
    element.textContent = t(element.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(element => {
    element.placeholder = t(element.dataset.i18nPlaceholder);
  });
  document.getElementById('languageButton').textContent = t('languageButton');
  form.elements.phone.title = t('phoneTitle');
  document.getElementById('billCopyLabel').textContent =
    form.elements.purchasedFromSahana.value === 'yes' ? t('purchaseBill') : t('purchaseBillOptional');
  document.getElementById('billCopyHelp').textContent =
    form.elements.purchasedFromSahana.value === 'yes' ? t('purchaseBillRequiredHelp') : t('purchaseBillOptionalHelp');
}

function setLanguage(nextLanguage) {
  language = nextLanguage;
  localStorage.setItem('sahanaCustomerPortalLanguage', language);
  applyLanguage();
  message.className = 'message';
  message.textContent = '';
  document.getElementById('languageDialog').close();
  if (lastTrackingData && !document.getElementById('trackingPanel').classList.contains('hidden')) {
    if (lastTrackingType === 'requestId') renderRequestIdTracking(lastTrackingData);
    else renderTracking(lastTrackingData);
  }
}

function showMessage(text, type = 'error') {
  message.textContent = text;
  message.className = `message visible ${type}`;
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function safeFileName(name) {
  return name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100);
}

async function uploadFile(file, folder, index) {
  if (file.size > 10 * 1024 * 1024) throw new Error(`${file.name} ${t('fileTooLarge')}.`);
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if (!allowed.includes(file.type)) throw new Error(`${file.name} ${t('invalidFile')}.`);
  const path = `incoming/${folder}/${index}-${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const { error } = await client.storage.from('service-documents').upload(path, file, {
    contentType: file.type,
    upsert: false
  });
  if (error) throw error;
  return path;
}

function formatMoney(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function localizedStatus(status) {
  const translations = {
    'New Request': ['New Request', 'புதிய கோரிக்கை'],
    Assigned: ['Assigned', 'ஒதுக்கப்பட்டது'],
    'Visit Scheduled': ['Visit Scheduled', 'வருகை திட்டமிடப்பட்டது'],
    'In Progress': ['In Progress', 'பணி நடைபெறுகிறது'],
    'Waiting for Spare Parts': ['Waiting for Spare Parts', 'உதிரிபாகங்களுக்காக காத்திருக்கிறது'],
    Completed: ['Completed', 'முடிக்கப்பட்டது'],
    'Payment Pending': ['Payment Pending', 'கட்டணம் நிலுவையில் உள்ளது'],
    Closed: ['Closed', 'நிறைவு செய்யப்பட்டது'],
    Rejected: ['Rejected', 'நிராகரிக்கப்பட்டது']
  };
  return translations[status]?.[language === 'ta' ? 1 : 0] || t('newRequestStatus');
}

function localizedDecision(decision) {
  if (decision === 'accepted') return t('accepted');
  if (decision === 'rejected') return t('rejected');
  return t('awaitingReview');
}

function renderTracking(data) {
  lastTrackingData = data;
  lastTrackingType = 'privateLink';
  document.getElementById('requestChoicePanel').classList.add('hidden');
  document.getElementById('requestPanel').classList.add('hidden');
  document.getElementById('requestIdPanel').classList.add('hidden');
  document.getElementById('trackingPanel').classList.remove('hidden');
  document.getElementById('refreshTrackingButton').classList.remove('hidden');
  const decision = data.requestDecision;
  const details = document.getElementById('trackingDetails');
  const rows = [
    ['nameLabel', data.customerName],
    ['machineLabel', [data.machineType, data.brandModel].filter(Boolean).join(' ')],
    ['issueLabel', data.issue],
    ...(decision ? [['decisionLabel', localizedDecision(decision)]] : []),
    ['statusLabel', `<span class="status">${escapeHtml(localizedStatus(data.status || 'New Request'))}</span>`],
    ...(data.technician ? [['technicianLabel', data.technician]] : []),
    ...(data.technician && data.visitDate ? [['visitDateLabel', new Date(`${data.visitDate}T00:00:00`).toLocaleDateString(language === 'ta' ? 'ta-IN' : 'en-IN', { day: '2-digit', month: 'short', year: 'numeric' })]] : []),
    ['totalAmountLabel', formatMoney(Number(data.serviceCharge || 0) + Number(data.partsCost || 0))],
    ['amountPaidLabel', formatMoney(data.amountPaid)],
    ['balanceLabel', formatMoney(data.balance)]
  ];
  details.innerHTML = `<label class="tracked-id">${t('requestIdLabel')}<input type="text" value="${escapeHtml(data.id)}" readonly /></label>` + rows.map(([label, value]) =>
    `<div class="detail"><strong>${escapeHtml(t(label))}</strong><span>${label === 'statusLabel' ? value : escapeHtml(value)}</span></div>`
  ).join('');
  document.getElementById('updatedAt').textContent = new Date(data.updatedAt).toLocaleString(language === 'ta' ? 'ta-IN' : 'en-IN');
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

async function lookupTracking(jobId, token) {
  const { data, error } = await client.rpc('track_service_request', {
    p_job_id: jobId,
    p_tracking_token: token
  });
  if (error) throw error;
  if (!data) throw new Error(t('privateRequestNotFound'));
  renderTracking(data);
}

async function lookupTrackingByRequestId(requestId) {
  const { data, error } = await client.rpc('track_service_request_by_id', {
    p_job_id: requestId.trim().toUpperCase()
  });
  if (error) throw error;
  if (!data) throw new Error(t('noRequestFound'));

  lastTrackingRequestId = requestId.trim().toUpperCase();
  renderRequestIdTracking(data);
}

function renderRequestIdTracking(data) {
  lastTrackingData = data;
  lastTrackingType = 'requestId';
  document.getElementById('requestChoicePanel').classList.add('hidden');
  document.getElementById('requestPanel').classList.add('hidden');
  document.getElementById('requestIdPanel').classList.add('hidden');
  document.getElementById('trackingPanel').classList.remove('hidden');
  document.getElementById('refreshTrackingButton').classList.add('hidden');
  const details = [
    `<label class="tracked-id">${t('requestIdLabel')}<input type="text" value="${escapeHtml(data.id)}" readonly /></label>`,
    ...(data.requestDecision ? [`<div class="detail"><strong>${escapeHtml(t('decisionLabel'))}</strong><span>${escapeHtml(localizedDecision(data.requestDecision))}</span></div>`] : []),
    `<div class="detail"><strong>${escapeHtml(t('statusLabel'))}</strong><span class="status">${escapeHtml(localizedStatus(data.status || 'New Request'))}</span></div>`,
    ...(data.technician ? [`<div class="detail"><strong>${escapeHtml(t('technicianLabel'))}</strong><span>${escapeHtml(data.technician)}</span></div>`] : []),
    ...(data.technician && data.visitDate ? [`<div class="detail"><strong>${escapeHtml(t('visitDateLabel'))}</strong><span>${escapeHtml(new Date(`${data.visitDate}T00:00:00`).toLocaleDateString(language === 'ta' ? 'ta-IN' : 'en-IN', { day: '2-digit', month: 'short', year: 'numeric' }))}</span></div>`] : [])
  ];
  document.getElementById('trackingDetails').innerHTML = details.join('');
  document.getElementById('updatedAt').textContent = new Date(data.updatedAt).toLocaleString(language === 'ta' ? 'ta-IN' : 'en-IN');
}

async function submitRequestIdLookup(event) {
  event.preventDefault();
  const button = document.getElementById('requestIdSubmit');
  const requestId = document.getElementById('requestIdInput').value.trim();
  if (!/^(?:REQ\d{5}|JOB-\d{6,})$/i.test(requestId)) {
    showMessage(t('enterRequestId'));
    return;
  }
  button.disabled = true;
  button.textContent = t('checking');
  message.className = 'message';
  try {
    await lookupTrackingByRequestId(requestId);
  } catch (error) {
    console.error('Request ID lookup failed.', error);
    showMessage(error.message || t('checkFailed'));
  } finally {
    button.disabled = false;
    button.textContent = t('checkStatus');
  }
}

async function submitRequest(event) {
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  const data = new FormData(form);
  const photos = Array.from(form.elements.machinePhotos.files || []);
  const bill = form.elements.billCopy.files[0];
  const purchasedFromSahana = data.get('purchasedFromSahana') === 'yes';
  const phone = String(data.get('phone')).trim();
  const issue = String(data.get('issue')).trim();
  if (!/^\d{10}$/.test(phone)) {
    showMessage(t('validPhone'));
    return;
  }
  if (/\p{N}/u.test(issue)) {
    showMessage(t('issueWordsOnly'));
    return;
  }
  if (!photos.length || (purchasedFromSahana && !bill)) {
    showMessage(purchasedFromSahana ? t('attachPhotoAndBill') : t('attachPhoto'));
    return;
  }
  if (photos.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
    showMessage(t('photoFormat'));
    return;
  }
  if (bill && !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(bill.type)) {
    showMessage(t('billFormat'));
    return;
  }

  button.disabled = true;
  button.textContent = t('uploading');
  message.className = 'message';
  const folder = crypto.randomUUID();

  try {
    const photoPaths = [];
    for (let i = 0; i < photos.length; i += 1) {
      photoPaths.push(await uploadFile(photos[i], folder, i + 1));
    }
    const billPath = bill ? await uploadFile(bill, folder, 'bill') : '';
    const trackingToken = randomToken();
    const requestData = {
      customerName: String(data.get('customerName')).trim(),
      phone,
      address: String(data.get('address')).trim(),
      machineType: String(data.get('machineType')),
      brandModel: String(data.get('brandModel')).trim(),
      issue,
      purchasedFromSahana,
      technician: '',
      visitDate: '',
      serviceCharge: 0,
      partsCost: 0,
      amountPaid: 0,
      createdAt: new Date().toISOString()
    };
    const { data: submitted, error } = await client.rpc('submit_customer_request', {
      p_job_data: requestData,
      p_machine_photo_paths: photoPaths,
      p_bill_path: billPath,
      p_tracking_token: trackingToken,
      p_purchased_from_sahana: purchasedFromSahana
    });
    if (error) throw error;

    const jobId = Array.isArray(submitted) ? submitted[0].job_id : submitted.job_id;
    const url = new URL(window.location.href);
    url.search = new URLSearchParams({ job: jobId, key: trackingToken }).toString();
    document.getElementById('requestId').textContent = jobId;
    const trackingLink = document.getElementById('trackingLink');
    trackingLink.href = url.toString();
    document.getElementById('successPanel').classList.remove('hidden');
    document.getElementById('requestChoicePanel').classList.add('hidden');
    document.getElementById('requestPanel').classList.add('hidden');
    document.getElementById('requestIdPanel').classList.add('hidden');
    document.getElementById('copyLinkButton').addEventListener('click', async () => {
      await navigator.clipboard.writeText(url.toString());
      showMessage(t('copiedLink'), 'success');
    });
    history.replaceState(null, '', url);
  } catch (error) {
    console.error('Service request submission failed.', error);
    showMessage(`${t('submitFailed')}: ${error.message || t('tryAgain')}`);
  } finally {
    button.disabled = false;
    button.textContent = t('submitRequest');
  }
}

async function init() {
  const savedLanguage = localStorage.getItem('sahanaCustomerPortalLanguage');
  language = savedLanguage === 'ta' ? 'ta' : 'en';
  applyLanguage();
  document.getElementById('languageButton').addEventListener('click', () => {
    document.getElementById('languageDialog').showModal();
  });
  document.getElementById('chooseEnglish').addEventListener('click', () => setLanguage('en'));
  document.getElementById('chooseTamil').addEventListener('click', () => setLanguage('ta'));
  if (!savedLanguage) document.getElementById('languageDialog').showModal();

  form.addEventListener('submit', submitRequest);
  requestIdForm.addEventListener('submit', submitRequestIdLookup);
  form.elements.phone.addEventListener('input', event => {
    event.currentTarget.value = event.currentTarget.value.replace(/\D/g, '').slice(0, 10);
  });
  form.elements.issue.addEventListener('input', event => {
    event.currentTarget.value = event.currentTarget.value.replace(/\p{N}/gu, '');
  });
  form.querySelectorAll('input[name="purchasedFromSahana"]').forEach(input => {
    input.addEventListener('change', () => {
      const purchasedHere = form.elements.purchasedFromSahana.value === 'yes';
      form.elements.billCopy.required = purchasedHere;
      applyLanguage();
    });
  });
  document.getElementById('chooseNewRequest').addEventListener('click', () => {
    document.getElementById('requestChoicePanel').classList.add('hidden');
    document.getElementById('requestPanel').classList.remove('hidden');
    document.getElementById('requestIdPanel').classList.add('hidden');
  });
  document.getElementById('chooseTrackRequest').addEventListener('click', () => {
    document.getElementById('requestChoicePanel').classList.add('hidden');
    document.getElementById('requestPanel').classList.add('hidden');
    document.getElementById('requestIdPanel').classList.remove('hidden');
  });
  document.getElementById('backToChoicesFromForm').addEventListener('click', showRequestChoices);
  document.getElementById('backToChoicesFromTracking').addEventListener('click', showRequestChoices);
  document.getElementById('backHomeFromTracking').addEventListener('click', showRequestChoices);
  document.getElementById('refreshTrackingButton').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const params = new URLSearchParams(window.location.search);
      const jobId = params.get('job');
      const token = params.get('key');
      if (jobId && token) await lookupTracking(jobId, token);
      else if (lastTrackingRequestId) await lookupTrackingByRequestId(lastTrackingRequestId);
    } catch (error) {
      showMessage(error.message || t('refreshFailed'));
    } finally {
      button.disabled = false;
    }
  });
  if (!client) {
    showMessage(t('notConfigured'));
    form.querySelector('button[type="submit"]').disabled = true;
    document.getElementById('requestIdSubmit').disabled = true;
    return;
  }
  const params = new URLSearchParams(window.location.search);
  const jobId = params.get('job');
  const token = params.get('key');
  const requestId = params.get('requestId');
  if (jobId && token) {
    document.getElementById('refreshTrackingButton').classList.remove('hidden');
  }
  if (jobId || token || requestId) {
    document.getElementById('requestChoicePanel').classList.add('hidden');
    if (requestId && !jobId && !token) {
      try {
        await lookupTrackingByRequestId(requestId);
      } catch (error) {
        console.error('Service request ID lookup failed.', error);
        showMessage(error.message || t('couldNotLoad'));
      }
      return;
    }
    if (!jobId || !token) {
      showMessage(t('incompleteLink'));
      return;
    }
    try {
      await lookupTracking(jobId, token);
    } catch (error) {
      console.error('Service request lookup failed.', error);
      showMessage(error.message || t('couldNotLoad'));
    }
  }
}

function showRequestChoices() {
  document.getElementById('requestChoicePanel').classList.remove('hidden');
  document.getElementById('requestPanel').classList.add('hidden');
  document.getElementById('requestIdPanel').classList.add('hidden');
  document.getElementById('trackingPanel').classList.add('hidden');
  document.getElementById('successPanel').classList.add('hidden');
  document.getElementById('requestIdInput').value = '';
  history.replaceState(null, '', window.location.pathname);
}

init();
