import express from "express";
import cors from "cors";
import { all, get, initializeDatabase, run } from "./db.js";

const app = express();
const PORT = process.env.PORT || 4000;
const ADMIN_KEY = process.env.ADMIN_KEY || "admin123";

app.use(cors());
app.use(express.json());

function toDate(value) {
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function daysBetweenInclusive(startDate, endDate) {
  const msInDay = 24 * 60 * 60 * 1000;
  return Math.round((endDate - startDate) / msInDay) + 1;
}

function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart <= bEnd && bStart <= aEnd;
}

function formatDate(dateObj) {
  return dateObj.toISOString().slice(0, 10);
}

function getMonthDateRange(year, month) {
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0);
  return { start, end };
}

async function getBookingsForVehicle(vehicleType, vehicleId, fromDate, toDate) {
  return all(
    `SELECT * FROM bookings
     WHERE vehicle_type = ?
       AND vehicle_id = ?
       AND payment_status != 'cancelled'
       AND NOT (end_date < ? OR start_date > ?)`,
    [vehicleType, vehicleId, fromDate, toDate]
  );
}

async function buildCarAvailability(carId, year, month) {
  const { start, end } = getMonthDateRange(year, month);
  const rows = await getBookingsForVehicle(
    "car",
    carId,
    formatDate(start),
    formatDate(end)
  );
  const days = {};

  for (let day = 1; day <= end.getDate(); day += 1) {
    days[day] = "green";
  }

  rows.forEach((booking) => {
    const bStart = toDate(booking.start_date);
    const bEnd = toDate(booking.end_date);
    for (let day = 1; day <= end.getDate(); day += 1) {
      const current = new Date(year, month - 1, day);
      if (rangesOverlap(current, current, bStart, bEnd)) {
        days[day] = "red";
      }
    }
  });

  return days;
}

async function buildBusAvailability(busId, year, month) {
  const bus = await get("SELECT * FROM buses WHERE id = ?", [busId]);
  if (!bus) {
    return null;
  }

  const { start, end } = getMonthDateRange(year, month);
  const rows = await getBookingsForVehicle(
    "bus",
    busId,
    formatDate(start),
    formatDate(end)
  );

  const seatsByDate = {};
  rows.forEach((booking) => {
    const bStart = toDate(booking.start_date);
    const bEnd = toDate(booking.end_date);
    for (let day = 1; day <= end.getDate(); day += 1) {
      const current = new Date(year, month - 1, day);
      if (rangesOverlap(current, current, bStart, bEnd)) {
        const key = formatDate(current);
        seatsByDate[key] = (seatsByDate[key] || 0) + booking.seats_booked;
      }
    }
  });

  const days = {};
  for (let day = 1; day <= end.getDate(); day += 1) {
    const date = new Date(year, month - 1, day);
    const key = formatDate(date);
    const filled = seatsByDate[key] || 0;
    days[day] = filled >= bus.total_seats ? "red" : "green";
  }

  return days;
}

function requireAdmin(req, res, next) {
  const adminKey = req.headers["x-admin-key"];
  if (adminKey !== ADMIN_KEY) {
    res.status(403).json({ message: "Invalid admin key" });
    return;
  }
  next();
}

function parsePositiveNumber(value, fallback = null) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/home-content", (_req, res) => {
  res.json({
    logo: "RideNow",
    offers: [
      "Flat 15% off on first car booking",
      "Bus ticket cashback up to Rs 250",
      "Weekend special: free cancellation till 6 hours"
    ],
    features: [
      "Live availability calendar",
      "Admin-controlled vehicle pricing",
      "Advance payment and instant confirmation",
      "Passenger contact saved for follow-up"
    ]
  });
});

app.get("/api/cars", async (req, res) => {
  const minSeater = parsePositiveNumber(req.query.minSeater);
  const maxPrice = parsePositiveNumber(req.query.maxPrice);
  const pricingModel = req.query.pricingModel;

  let query = "SELECT * FROM cars WHERE 1 = 1";
  const params = [];

  if (minSeater) {
    query += " AND seater >= ?";
    params.push(minSeater);
  }
  if (maxPrice) {
    query += " AND (price_per_day <= ? OR fixed_price <= ?)";
    params.push(maxPrice, maxPrice);
  }
  if (pricingModel === "fixed" || pricingModel === "per_day") {
    query += " AND pricing_model = ?";
    params.push(pricingModel);
  }

  query += " ORDER BY id";
  const cars = await all(query, params);
  res.json(cars);
});

app.get("/api/cars/:id", async (req, res) => {
  const carId = Number(req.params.id);
  const car = await get("SELECT * FROM cars WHERE id = ?", [carId]);
  if (!car) {
    res.status(404).json({ message: "Car not found" });
    return;
  }
  res.json(car);
});

app.post("/api/admin/cars", requireAdmin, async (req, res) => {
  const {
    name,
    seater,
    pricePerDay,
    fixedPrice,
    pricingModel = "per_day",
    imageUrl = ""
  } = req.body;

  const nextSeater = parsePositiveNumber(seater);
  const nextPricePerDay = parsePositiveNumber(pricePerDay);
  const nextFixedPrice = parsePositiveNumber(fixedPrice);
  const nextPricingModel =
    pricingModel === "fixed" || pricingModel === "per_day" ? pricingModel : null;

  if (!name || !nextSeater || !nextPricePerDay || !nextFixedPrice || !nextPricingModel) {
    res.status(400).json({ message: "Invalid car payload" });
    return;
  }

  const result = await run(
    `INSERT INTO cars (name, seater, price_per_day, fixed_price, pricing_model, image_url)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [name.trim(), nextSeater, nextPricePerDay, nextFixedPrice, nextPricingModel, imageUrl]
  );

  const created = await get("SELECT * FROM cars WHERE id = ?", [result.lastID]);
  res.status(201).json(created);
});

app.put("/api/admin/cars/:id", requireAdmin, async (req, res) => {
  const carId = Number(req.params.id);
  const existing = await get("SELECT * FROM cars WHERE id = ?", [carId]);
  if (!existing) {
    res.status(404).json({ message: "Car not found" });
    return;
  }

  const name = req.body.name?.trim() || existing.name;
  const seater = parsePositiveNumber(req.body.seater, existing.seater);
  const pricePerDay = parsePositiveNumber(req.body.pricePerDay, existing.price_per_day);
  const fixedPrice = parsePositiveNumber(req.body.fixedPrice, existing.fixed_price);
  const pricingModel =
    req.body.pricingModel === "fixed" || req.body.pricingModel === "per_day"
      ? req.body.pricingModel
      : existing.pricing_model;
  const imageUrl = req.body.imageUrl ?? existing.image_url;

  if (!seater || !pricePerDay || !fixedPrice) {
    res.status(400).json({ message: "Invalid values for update" });
    return;
  }

  await run(
    `UPDATE cars
     SET name = ?, seater = ?, price_per_day = ?, fixed_price = ?, pricing_model = ?, image_url = ?
     WHERE id = ?`,
    [name, seater, pricePerDay, fixedPrice, pricingModel, imageUrl, carId]
  );

  const updated = await get("SELECT * FROM cars WHERE id = ?", [carId]);
  res.json(updated);
});

app.delete("/api/admin/cars/:id", requireAdmin, async (req, res) => {
  const carId = Number(req.params.id);
  const existing = await get("SELECT * FROM cars WHERE id = ?", [carId]);
  if (!existing) {
    res.status(404).json({ message: "Car not found" });
    return;
  }

  const activeBooking = await get(
    `SELECT id FROM bookings
     WHERE vehicle_type = 'car'
       AND vehicle_id = ?
       AND payment_status != 'cancelled'
     LIMIT 1`,
    [carId]
  );

  if (activeBooking) {
    res.status(409).json({ message: "Cannot delete car with active bookings" });
    return;
  }

  await run("DELETE FROM cars WHERE id = ?", [carId]);
  res.json({ message: "Car deleted successfully" });
});

app.patch("/api/cars/:id/admin-pricing", requireAdmin, async (req, res) => {
  const carId = Number(req.params.id);
  const { pricePerDay, fixedPrice, pricingModel } = req.body;

  const car = await get("SELECT * FROM cars WHERE id = ?", [carId]);
  if (!car) {
    res.status(404).json({ message: "Car not found" });
    return;
  }

  const nextPerDay = Number(pricePerDay ?? car.price_per_day);
  const nextFixedPrice = Number(fixedPrice ?? car.fixed_price);
  const nextPricingModel =
    pricingModel === "fixed" || pricingModel === "per_day"
      ? pricingModel
      : car.pricing_model;

  await run(
    `UPDATE cars
     SET price_per_day = ?, fixed_price = ?, pricing_model = ?
     WHERE id = ?`,
    [nextPerDay, nextFixedPrice, nextPricingModel, carId]
  );

  const updated = await get("SELECT * FROM cars WHERE id = ?", [carId]);
  res.json(updated);
});

app.get("/api/cars/:id/availability", async (req, res) => {
  const carId = Number(req.params.id);
  const year = Number(req.query.year);
  const month = Number(req.query.month);

  if (!year || !month || month < 1 || month > 12) {
    res.status(400).json({ message: "Provide valid year and month" });
    return;
  }

  const car = await get("SELECT * FROM cars WHERE id = ?", [carId]);
  if (!car) {
    res.status(404).json({ message: "Car not found" });
    return;
  }

  const days = await buildCarAvailability(carId, year, month);
  res.json({ year, month, days });
});

app.post("/api/cars/:id/book", async (req, res) => {
  const carId = Number(req.params.id);
  const { customerName, mobile, startDate, endDate, advanceAmount } = req.body;

  if (!customerName || !mobile || !startDate || !endDate) {
    res.status(400).json({ message: "Missing required booking fields" });
    return;
  }

  const car = await get("SELECT * FROM cars WHERE id = ?", [carId]);
  if (!car) {
    res.status(404).json({ message: "Car not found" });
    return;
  }

  const start = toDate(startDate);
  const end = toDate(endDate);
  if (!start || !end || start > end) {
    res.status(400).json({ message: "Invalid date range" });
    return;
  }

  const overlapping = await getBookingsForVehicle("car", carId, startDate, endDate);
  if (overlapping.length > 0) {
    res.status(409).json({ message: "Car already booked in selected range" });
    return;
  }

  const totalDays = daysBetweenInclusive(start, end);
  const totalPrice =
    car.pricing_model === "fixed"
      ? Number(car.fixed_price)
      : Number(car.price_per_day) * totalDays;

  const minimumAdvance = Math.ceil(totalPrice * 0.3);
  const advancePaid = Number(advanceAmount || 0);

  if (advancePaid < minimumAdvance) {
    res.status(400).json({
      message: `Minimum advance is Rs ${minimumAdvance}`,
      minimumAdvance,
      totalPrice
    });
    return;
  }

  const result = await run(
    `INSERT INTO bookings
      (vehicle_type, vehicle_id, customer_name, mobile, start_date, end_date, seats_booked, total_price, advance_paid, payment_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      "car",
      carId,
      customerName,
      mobile,
      startDate,
      endDate,
      1,
      totalPrice,
      advancePaid,
      "paid"
    ]
  );

  res.status(201).json({
    bookingId: result.lastID,
    totalPrice,
    advancePaid,
    pendingAmount: totalPrice - advancePaid,
    message: "Car booking confirmed"
  });
});

app.get("/api/buses", async (req, res) => {
  const from = req.query.from;
  const to = req.query.to;
  const minSeats = parsePositiveNumber(req.query.minSeats);
  const maxPrice = parsePositiveNumber(req.query.maxPrice);

  let query = "SELECT * FROM buses WHERE 1 = 1";
  const params = [];

  if (from) {
    query += " AND LOWER(from_city) = LOWER(?)";
    params.push(from.trim());
  }
  if (to) {
    query += " AND LOWER(to_city) = LOWER(?)";
    params.push(to.trim());
  }
  if (minSeats) {
    query += " AND total_seats >= ?";
    params.push(minSeats);
  }
  if (maxPrice) {
    query += " AND base_price <= ?";
    params.push(maxPrice);
  }

  query += " ORDER BY id";
  const buses = await all(query, params);
  res.json(buses);
});

app.get("/api/buses/:id", async (req, res) => {
  const busId = Number(req.params.id);
  const bus = await get("SELECT * FROM buses WHERE id = ?", [busId]);
  if (!bus) {
    res.status(404).json({ message: "Bus not found" });
    return;
  }
  res.json(bus);
});

app.post("/api/admin/buses", requireAdmin, async (req, res) => {
  const {
    name,
    busType,
    totalSeats,
    basePrice,
    fromCity,
    toCity,
    departureTime
  } = req.body;

  const nextTotalSeats = parsePositiveNumber(totalSeats);
  const nextBasePrice = parsePositiveNumber(basePrice);

  if (
    !name ||
    !busType ||
    !nextTotalSeats ||
    !nextBasePrice ||
    !fromCity ||
    !toCity ||
    !departureTime
  ) {
    res.status(400).json({ message: "Invalid bus payload" });
    return;
  }

  const result = await run(
    `INSERT INTO buses (name, bus_type, total_seats, base_price, from_city, to_city, departure_time)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [name.trim(), busType.trim(), nextTotalSeats, nextBasePrice, fromCity.trim(), toCity.trim(), departureTime.trim()]
  );

  const created = await get("SELECT * FROM buses WHERE id = ?", [result.lastID]);
  res.status(201).json(created);
});

app.put("/api/admin/buses/:id", requireAdmin, async (req, res) => {
  const busId = Number(req.params.id);
  const existing = await get("SELECT * FROM buses WHERE id = ?", [busId]);
  if (!existing) {
    res.status(404).json({ message: "Bus not found" });
    return;
  }

  const name = req.body.name?.trim() || existing.name;
  const busType = req.body.busType?.trim() || existing.bus_type;
  const totalSeats = parsePositiveNumber(req.body.totalSeats, existing.total_seats);
  const basePrice = parsePositiveNumber(req.body.basePrice, existing.base_price);
  const fromCity = req.body.fromCity?.trim() || existing.from_city;
  const toCity = req.body.toCity?.trim() || existing.to_city;
  const departureTime = req.body.departureTime?.trim() || existing.departure_time;

  if (!totalSeats || !basePrice) {
    res.status(400).json({ message: "Invalid values for update" });
    return;
  }

  await run(
    `UPDATE buses
     SET name = ?, bus_type = ?, total_seats = ?, base_price = ?, from_city = ?, to_city = ?, departure_time = ?
     WHERE id = ?`,
    [name, busType, totalSeats, basePrice, fromCity, toCity, departureTime, busId]
  );

  const updated = await get("SELECT * FROM buses WHERE id = ?", [busId]);
  res.json(updated);
});

app.delete("/api/admin/buses/:id", requireAdmin, async (req, res) => {
  const busId = Number(req.params.id);
  const existing = await get("SELECT * FROM buses WHERE id = ?", [busId]);
  if (!existing) {
    res.status(404).json({ message: "Bus not found" });
    return;
  }

  const activeBooking = await get(
    `SELECT id FROM bookings
     WHERE vehicle_type = 'bus'
       AND vehicle_id = ?
       AND payment_status != 'cancelled'
     LIMIT 1`,
    [busId]
  );

  if (activeBooking) {
    res.status(409).json({ message: "Cannot delete bus with active bookings" });
    return;
  }

  await run("DELETE FROM buses WHERE id = ?", [busId]);
  res.json({ message: "Bus deleted successfully" });
});

app.get("/api/buses/:id/availability", async (req, res) => {
  const busId = Number(req.params.id);
  const year = Number(req.query.year);
  const month = Number(req.query.month);

  if (!year || !month || month < 1 || month > 12) {
    res.status(400).json({ message: "Provide valid year and month" });
    return;
  }

  const days = await buildBusAvailability(busId, year, month);
  if (!days) {
    res.status(404).json({ message: "Bus not found" });
    return;
  }

  res.json({ year, month, days });
});

app.post("/api/buses/:id/book", async (req, res) => {
  const busId = Number(req.params.id);
  const { customerName, mobile, journeyDate, seats = 1, advanceAmount } = req.body;

  if (!customerName || !mobile || !journeyDate) {
    res.status(400).json({ message: "Missing required booking fields" });
    return;
  }

  const bus = await get("SELECT * FROM buses WHERE id = ?", [busId]);
  if (!bus) {
    res.status(404).json({ message: "Bus not found" });
    return;
  }

  const seatsRequested = Math.max(1, Number(seats));
  const date = toDate(journeyDate);
  if (!date) {
    res.status(400).json({ message: "Invalid journey date" });
    return;
  }

  const existing = await all(
    `SELECT SUM(seats_booked) as total FROM bookings
     WHERE vehicle_type = 'bus'
       AND vehicle_id = ?
       AND payment_status != 'cancelled'
       AND start_date <= ?
       AND end_date >= ?`,
    [busId, journeyDate, journeyDate]
  );

  const filledSeats = Number(existing[0]?.total || 0);
  const availableSeats = bus.total_seats - filledSeats;

  if (availableSeats < seatsRequested) {
    res.status(409).json({
      message: "Not enough seats available",
      availableSeats
    });
    return;
  }

  const totalPrice = Number(bus.base_price) * seatsRequested;
  const minimumAdvance = Math.ceil(totalPrice * 0.25);
  const advancePaid = Number(advanceAmount || 0);

  if (advancePaid < minimumAdvance) {
    res.status(400).json({
      message: `Minimum advance is Rs ${minimumAdvance}`,
      minimumAdvance,
      totalPrice
    });
    return;
  }

  const result = await run(
    `INSERT INTO bookings
      (vehicle_type, vehicle_id, customer_name, mobile, start_date, end_date, seats_booked, total_price, advance_paid, payment_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      "bus",
      busId,
      customerName,
      mobile,
      journeyDate,
      journeyDate,
      seatsRequested,
      totalPrice,
      advancePaid,
      "paid"
    ]
  );

  res.status(201).json({
    bookingId: result.lastID,
    totalPrice,
    advancePaid,
    pendingAmount: totalPrice - advancePaid,
    message: "Bus booking confirmed"
  });
});

app.get("/api/bookings", requireAdmin, async (_req, res) => {
  const bookings = await all("SELECT * FROM bookings ORDER BY created_at DESC");
  res.json(bookings);
});

app.get("/api/bookings/track/mobile/:mobile", async (req, res) => {
  const mobile = req.params.mobile?.trim();
  if (!mobile) {
    res.status(400).json({ message: "Mobile is required" });
    return;
  }
  const rows = await all(
    "SELECT * FROM bookings WHERE mobile = ? ORDER BY created_at DESC",
    [mobile]
  );
  res.json(rows);
});

app.get("/api/bookings/:id", requireAdmin, async (req, res) => {
  const bookingId = Number(req.params.id);
  const booking = await get("SELECT * FROM bookings WHERE id = ?", [bookingId]);
  if (!booking) {
    res.status(404).json({ message: "Booking not found" });
    return;
  }
  res.json(booking);
});

app.patch("/api/bookings/:id/cancel", async (req, res) => {
  const bookingId = Number(req.params.id);
  const mobile = req.body.mobile?.trim();
  const adminKey = req.headers["x-admin-key"];
  const isAdmin = adminKey === ADMIN_KEY;

  const booking = await get("SELECT * FROM bookings WHERE id = ?", [bookingId]);
  if (!booking) {
    res.status(404).json({ message: "Booking not found" });
    return;
  }

  if (!isAdmin && mobile !== booking.mobile) {
    res.status(403).json({ message: "Not authorized to cancel this booking" });
    return;
  }

  if (booking.payment_status === "cancelled") {
    res.status(400).json({ message: "Booking is already cancelled" });
    return;
  }

  await run("UPDATE bookings SET payment_status = 'cancelled' WHERE id = ?", [bookingId]);
  const updated = await get("SELECT * FROM bookings WHERE id = ?", [bookingId]);
  res.json({
    message: "Booking cancelled successfully",
    booking: updated
  });
});

app.get("/api/admin/dashboard", requireAdmin, async (_req, res) => {
  const [
    totalCars,
    totalBuses,
    totalBookings,
    activeBookings,
    cancelledBookings,
    revenue
  ] = await Promise.all([
    get("SELECT COUNT(*) AS count FROM cars"),
    get("SELECT COUNT(*) AS count FROM buses"),
    get("SELECT COUNT(*) AS count FROM bookings"),
    get("SELECT COUNT(*) AS count FROM bookings WHERE payment_status != 'cancelled'"),
    get("SELECT COUNT(*) AS count FROM bookings WHERE payment_status = 'cancelled'"),
    get("SELECT COALESCE(SUM(advance_paid), 0) AS value FROM bookings WHERE payment_status != 'cancelled'")
  ]);

  res.json({
    fleet: {
      cars: totalCars?.count || 0,
      buses: totalBuses?.count || 0
    },
    bookings: {
      total: totalBookings?.count || 0,
      active: activeBookings?.count || 0,
      cancelled: cancelledBookings?.count || 0
    },
    revenue: {
      advanceCollected: Number(revenue?.value || 0)
    }
  });
});

app.use((error, _req, res, _next) => {
  console.error("Unhandled API error:", error);
  res.status(500).json({ message: "Something went wrong" });
});

initializeDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Backend running on http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to initialize database:", error);
    process.exit(1);
  });
