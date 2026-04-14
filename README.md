# ridenow

Simple starter project with separate backend and frontend for:
- Home page with logo/nav/offers/features
- Car rental with date-wise red/green calendar
- Bus booking with seat-based availability
- Advance payment flow and booking storage in DB

## Structure
- `backend/` Express + SQLite APIs
- `frontend/` React + Vite app

## Backend APIs
- `GET /api/home-content`
- `GET /api/cars`
- `GET /api/cars?minSeater=4&maxPrice=3000&pricingModel=per_day`
- `GET /api/cars/:id`
- `GET /api/cars/:id/availability?year=YYYY&month=M`
- `POST /api/cars/:id/book`
- `PATCH /api/cars/:id/admin-pricing` (header: `x-admin-key: admin123`)
- `POST /api/admin/cars` (admin)
- `PUT /api/admin/cars/:id` (admin)
- `DELETE /api/admin/cars/:id` (admin)
- `GET /api/buses`
- `GET /api/buses?from=Delhi&to=Jaipur&minSeats=20&maxPrice=1200`
- `GET /api/buses/:id`
- `GET /api/buses/:id/availability?year=YYYY&month=M`
- `POST /api/buses/:id/book`
- `POST /api/admin/buses` (admin)
- `PUT /api/admin/buses/:id` (admin)
- `DELETE /api/admin/buses/:id` (admin)
- `GET /api/bookings` (admin)
- `GET /api/bookings/:id` (admin)
- `GET /api/bookings/track/mobile/:mobile`
- `PATCH /api/bookings/:id/cancel` (admin via header OR customer via mobile in body)
- `GET /api/admin/dashboard` (admin)

## Run
1. Install dependencies:
   - `npm install`
   - `npm install --workspace backend`
   - `npm install --workspace frontend`
2. Start backend:
   - `npm run start:backend`
3. Start frontend:
   - `npm run start:frontend`
4. Open `http://localhost:5173`

Backend runs on `http://localhost:4000`.

## Notes
- Car availability: booked dates = red, free dates = green.
- Bus availability: full dates = red, available dates = green.
- Booking stores customer mobile and payment details in SQLite.
- This is starter code and ready for future features.
