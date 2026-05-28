'use strict';
const express  = require('express');
const session  = require('express-session');
const bcrypt   = require('bcryptjs');
const cors     = require('cors');
const fs       = require('fs');
const path     = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;
const DB   = path.join(__dirname, 'db');

// ── ensure DB folder and files ──────────────────────────────────────────────
['bookings.json','reservations.json','admin.json','settings.json'].forEach(f => {
  const fp = path.join(DB, f);
  if (!fs.existsSync(fp)) fs.writeFileSync(fp, f === 'admin.json' ? '[]' : f === 'settings.json' ? '{}' : '[]');
});

// ── seed default admin if none exists ───────────────────────────────────────
const adminFile = path.join(DB, 'admin.json');
let admins = readJSON(adminFile);
if (admins.length === 0) {
  const hash = bcrypt.hashSync('admin123', 10);
  admins.push({ id: 1, username: 'admin', password: hash, name: 'Hotel Admin' });
  writeJSON(adminFile, admins);
  console.log('Default admin created → username: admin | password: admin123');
  console.log('CHANGE THIS PASSWORD from the admin panel immediately!');
}

// seed default settings
const settingsFile = path.join(DB, 'settings.json');
let settings = readJSON(settingsFile);
if (!settings.hotelName) {
  settings = {
    hotelName:      'The Comfort Stop',
    phone:          '+91 99999 99999',
    whatsapp:       '919999999999',
    address:        'National Highway, [City], India',
    email:          'stay@thecomfortstop.in',
    deluxePrice:    1499,
    familyPrice:    2299,
    premiumPrice:   3199,
    deluxeRooms:    10,
    familyRooms:    6,
    premiumRooms:   4,
  };
  writeJSON(settingsFile, settings);
}

// ── middleware ───────────────────────────────────────────────────────────────
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: 'comfort-stop-secret-2025',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 8 * 60 * 60 * 1000 } // 8 hours
}));
app.use(express.static(path.join(__dirname, 'public')));

// ── helpers ──────────────────────────────────────────────────────────────────
function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return []; }
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}
function nextId(arr) {
  return arr.length ? Math.max(...arr.map(x => x.id || 0)) + 1 : 1;
}
function authGuard(req, res, next) {
  if (req.session && req.session.admin) return next();
  res.status(401).json({ error: 'Unauthorized' });
}
function timestamp() {
  return new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
}
function waLink(phone, msg) {
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

// ─────────────────────────────────────────────────────────────────────────────
//  PUBLIC API
// ─────────────────────────────────────────────────────────────────────────────

// GET settings (public — frontend reads prices etc.)
app.get('/api/settings', (req, res) => {
  const s = readJSON(settingsFile);
  // strip nothing — prices are public
  res.json(s);
});

// POST room booking
app.post('/api/book-room', (req, res) => {
  const { name, phone, roomType, checkIn, checkOut, guests, specialRequest } = req.body;
  if (!name || !phone || !roomType || !checkIn || !checkOut) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  const s    = readJSON(settingsFile);
  const data = readJSON(path.join(DB, 'bookings.json'));
  const id   = nextId(data);
  const booking = {
    id,
    name:           name.trim(),
    phone:          phone.trim(),
    roomType,
    checkIn,
    checkOut,
    guests:         guests || 1,
    specialRequest: specialRequest || '',
    status:         'pending',  // pending | confirmed | cancelled
    createdAt:      timestamp()
  };
  data.push(booking);
  writeJSON(path.join(DB, 'bookings.json'), data);

  // WhatsApp message to guest
  const guestMsg =
    `Hello ${name}! 🏨\n\nYour room booking at *The Comfort Stop* has been received!\n\n` +
    `📋 Booking Details:\n` +
    `• Room: ${roomType}\n• Check-in: ${checkIn}\n• Check-out: ${checkOut}\n• Guests: ${guests}\n\n` +
    `We will confirm your booking shortly.\nFor any queries, reply here.\n\n_The Comfort Stop Team_`;

  // WhatsApp message to hotel owner
  const ownerMsg =
    `🔔 *New Room Booking #${id}*\n\n` +
    `👤 ${name}\n📞 ${phone}\n🛏 Room: ${roomType}\n` +
    `📅 Check-in: ${checkIn} → ${checkOut}\n👥 Guests: ${guests}\n` +
    `📝 Note: ${specialRequest || 'None'}\n\n` +
    `Reply to confirm.`;

  res.json({
    success: true,
    bookingId: id,
    guestWhatsApp:  waLink(phone.replace(/\D/g,''), guestMsg),
    ownerWhatsApp:  waLink(s.whatsapp, ownerMsg),
    message: `Booking #${id} saved. Open WhatsApp links to notify.`
  });
});

// POST dining reservation
app.post('/api/reserve-dining', (req, res) => {
  const { name, phone, guests, date, time, seating, specialRequest } = req.body;
  if (!name || !phone || !date || !time) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  const s    = readJSON(settingsFile);
  const data = readJSON(path.join(DB, 'reservations.json'));
  const id   = nextId(data);
  const reservation = {
    id,
    name:           name.trim(),
    phone:          phone.trim(),
    guests:         guests || 2,
    date,
    time,
    seating:        seating || 'No Preference',
    specialRequest: specialRequest || '',
    status:         'pending',
    createdAt:      timestamp()
  };
  data.push(reservation);
  writeJSON(path.join(DB, 'reservations.json'), data);

  const guestMsg =
    `Hello ${name}! 🍽️\n\nYour dining reservation at *The Comfort Stop Restaurant* is received!\n\n` +
    `📋 Details:\n• Date: ${date}\n• Time: ${time}\n• Guests: ${guests}\n• Seating: ${seating}\n\n` +
    `We look forward to serving you!\n\n_The Comfort Stop Team_`;

  const ownerMsg =
    `🔔 *New Dining Reservation #${id}*\n\n` +
    `👤 ${name}\n📞 ${phone}\n📅 ${date} at ${time}\n` +
    `👥 Guests: ${guests}\n💺 Seating: ${seating}\n` +
    `📝 Note: ${specialRequest || 'None'}`;

  res.json({
    success: true,
    reservationId: id,
    guestWhatsApp:  waLink(phone.replace(/\D/g,''), guestMsg),
    ownerWhatsApp:  waLink(s.whatsapp, ownerMsg),
    message: `Reservation #${id} saved.`
  });
});

// GET live room availability count
app.get('/api/availability', (req, res) => {
  const s        = readJSON(settingsFile);
  const bookings = readJSON(path.join(DB, 'bookings.json'));
  const today    = new Date().toISOString().split('T')[0];
  // count active bookings for today
  const active = bookings.filter(b =>
    b.status !== 'cancelled' && b.checkIn <= today && b.checkOut >= today
  );
  const count = (type) => active.filter(b => b.roomType === type).length;
  res.json({
    deluxe:  Math.max(0, s.deluxeRooms  - count('Deluxe Room')),
    family:  Math.max(0, s.familyRooms  - count('Family Room')),
    premium: Math.max(0, s.premiumRooms - count('Premium Room')),
  });
});

// ─────────────────────────────────────────────────────────────────────────────
//  ADMIN AUTH
// ─────────────────────────────────────────────────────────────────────────────

app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;
  const admins = readJSON(adminFile);
  const admin  = admins.find(a => a.username === username);
  if (!admin || !bcrypt.compareSync(password, admin.password)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  req.session.admin = { id: admin.id, username: admin.username, name: admin.name };
  res.json({ success: true, name: admin.name });
});

app.post('/api/admin/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

app.get('/api/admin/me', authGuard, (req, res) => {
  res.json(req.session.admin);
});

// Change admin password
app.post('/api/admin/change-password', authGuard, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!newPassword || newPassword.length < 6)
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  const admins = readJSON(adminFile);
  const idx    = admins.findIndex(a => a.id === req.session.admin.id);
  if (idx === -1 || !bcrypt.compareSync(currentPassword, admins[idx].password))
    return res.status(401).json({ error: 'Current password incorrect' });
  admins[idx].password = bcrypt.hashSync(newPassword, 10);
  writeJSON(adminFile, admins);
  res.json({ success: true });
});

// ─────────────────────────────────────────────────────────────────────────────
//  ADMIN — BOOKINGS
// ─────────────────────────────────────────────────────────────────────────────

app.get('/api/admin/bookings', authGuard, (req, res) => {
  let data = readJSON(path.join(DB, 'bookings.json'));
  // sort newest first
  data.sort((a,b) => b.id - a.id);
  res.json(data);
});

app.patch('/api/admin/bookings/:id', authGuard, (req, res) => {
  const data = readJSON(path.join(DB, 'bookings.json'));
  const idx  = data.findIndex(b => b.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  Object.assign(data[idx], req.body);
  writeJSON(path.join(DB, 'bookings.json'), data);
  res.json(data[idx]);
});

app.delete('/api/admin/bookings/:id', authGuard, (req, res) => {
  let data = readJSON(path.join(DB, 'bookings.json'));
  const before = data.length;
  data = data.filter(b => b.id !== parseInt(req.params.id));
  if (data.length === before) return res.status(404).json({ error: 'Not found' });
  writeJSON(path.join(DB, 'bookings.json'), data);
  res.json({ success: true });
});

// ─────────────────────────────────────────────────────────────────────────────
//  ADMIN — DINING RESERVATIONS
// ─────────────────────────────────────────────────────────────────────────────

app.get('/api/admin/reservations', authGuard, (req, res) => {
  let data = readJSON(path.join(DB, 'reservations.json'));
  data.sort((a,b) => b.id - a.id);
  res.json(data);
});

app.patch('/api/admin/reservations/:id', authGuard, (req, res) => {
  const data = readJSON(path.join(DB, 'reservations.json'));
  const idx  = data.findIndex(r => r.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  Object.assign(data[idx], req.body);
  writeJSON(path.join(DB, 'reservations.json'), data);
  res.json(data[idx]);
});

app.delete('/api/admin/reservations/:id', authGuard, (req, res) => {
  let data = readJSON(path.join(DB, 'reservations.json'));
  data = data.filter(r => r.id !== parseInt(req.params.id));
  writeJSON(path.join(DB, 'reservations.json'), data);
  res.json({ success: true });
});

// ─────────────────────────────────────────────────────────────────────────────
//  ADMIN — SETTINGS (edit everything from panel)
// ─────────────────────────────────────────────────────────────────────────────

app.get('/api/admin/settings', authGuard, (req, res) => {
  res.json(readJSON(settingsFile));
});

app.put('/api/admin/settings', authGuard, (req, res) => {
  const current = readJSON(settingsFile);
  const updated = Object.assign(current, req.body);
  writeJSON(settingsFile, updated);
  res.json(updated);
});

// ─────────────────────────────────────────────────────────────────────────────
//  ADMIN — STATS DASHBOARD
// ─────────────────────────────────────────────────────────────────────────────

app.get('/api/admin/stats', authGuard, (req, res) => {
  const bookings     = readJSON(path.join(DB, 'bookings.json'));
  const reservations = readJSON(path.join(DB, 'reservations.json'));
  const s            = readJSON(settingsFile);
  const today        = new Date().toISOString().split('T')[0];

  const todayBookings = bookings.filter(b => b.createdAt && b.checkIn === today);
  const pendingB      = bookings.filter(b => b.status === 'pending').length;
  const confirmedB    = bookings.filter(b => b.status === 'confirmed').length;
  const todayDining   = reservations.filter(r => r.date === today);
  const pendingR      = reservations.filter(r => r.status === 'pending').length;

  // Revenue estimate from confirmed bookings
  const priceMap = { 'Deluxe Room': s.deluxePrice, 'Family Room': s.familyPrice, 'Premium Room': s.premiumPrice };
  const revenue  = bookings
    .filter(b => b.status === 'confirmed')
    .reduce((sum, b) => {
      const nights = b.checkIn && b.checkOut
        ? Math.max(1, Math.ceil((new Date(b.checkOut) - new Date(b.checkIn)) / 86400000))
        : 1;
      return sum + (priceMap[b.roomType] || 0) * nights;
    }, 0);

  res.json({
    totalBookings:     bookings.length,
    pendingBookings:   pendingB,
    confirmedBookings: confirmedB,
    todayBookings:     todayBookings.length,
    totalReservations: reservations.length,
    pendingDining:     pendingR,
    todayDining:       todayDining.length,
    estimatedRevenue:  revenue,
  });
});

// ── serve admin panel ─────────────────────────────────────────────────────────
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// ── serve frontend ────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n✅  The Comfort Stop backend running at http://localhost:${PORT}`);
  console.log(`🔑  Admin panel: http://localhost:${PORT}/admin`);
  console.log(`    username: admin | password: admin123\n`);
});
