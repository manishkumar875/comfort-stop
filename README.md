# The Comfort Stop — Hotel Backend

## Quick Start

```bash
npm install
node server.js
```

Open: http://localhost:3000
Admin: http://localhost:3000/admin

Default login:
- username: admin
- password: admin123
⚠️  Change this immediately from Admin → Change Password

---

## What's Connected

| Feature | Endpoint | Stored in |
|---|---|---|
| Room Booking | POST /api/book-room | db/bookings.json |
| Dining Reservation | POST /api/reserve-dining | db/reservations.json |
| Live Availability | GET /api/availability | calculated live |
| Hotel Settings | GET /api/settings | db/settings.json |
| Admin Login | POST /api/admin/login | db/admin.json |

## WhatsApp Flow

1. Guest fills form on website
2. Booking saved to JSON database
3. Server returns two WhatsApp links:
   - **guestWhatsApp** → pre-filled confirmation message to guest
   - **ownerWhatsApp** → alert to hotel owner
4. Frontend opens guest WhatsApp link in new tab
5. Admin panel shows booking with WA button to message guest anytime

## Admin Panel Features

- Dashboard with live stats + revenue estimate
- Room Bookings: view, confirm, cancel, delete, WhatsApp guest
- Dining Reservations: same controls
- Settings: change hotel name, phone, WhatsApp number, room prices, room inventory
- Change Password

## Customise

Edit `db/settings.json` directly OR use Admin → Settings panel:
```json
{
  "hotelName": "The Comfort Stop",
  "phone": "+91 XXXXXXXXXX",
  "whatsapp": "91XXXXXXXXXX",
  "address": "NH-XX, City, State, India",
  "email": "stay@yourhotel.com",
  "deluxePrice": 1499,
  "familyPrice": 2299,
  "premiumPrice": 3199,
  "deluxeRooms": 10,
  "familyRooms": 6,
  "premiumRooms": 4
}
```

## Deploy to VPS / cPanel Node

```bash
# Install PM2 for always-on
npm install -g pm2
pm2 start server.js --name comfort-stop
pm2 save
pm2 startup
```

## Files

```
comfort-stop/
├── server.js          ← Express backend
├── package.json
├── public/
│   ├── index.html     ← Hotel website (frontend)
│   └── admin.html     ← Admin panel
└── db/
    ├── bookings.json      ← Room bookings
    ├── reservations.json  ← Dining reservations
    ├── admin.json         ← Admin credentials (hashed)
    └── settings.json      ← Hotel config
```
