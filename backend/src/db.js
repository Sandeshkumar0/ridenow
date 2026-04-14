import sqlite3 from "sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.join(__dirname, "..", "database", "rentals.db");

export const db = new sqlite3.Database(dbPath);

export const run = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) {
        reject(err);
        return;
      }
      resolve(this);
    });
  });

export const all = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(rows);
    });
  });

export const get = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(row);
    });
  });

export async function initializeDatabase() {
  await run(`
    CREATE TABLE IF NOT EXISTS cars (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      seater INTEGER NOT NULL,
      price_per_day REAL NOT NULL,
      fixed_price REAL NOT NULL,
      pricing_model TEXT NOT NULL DEFAULT 'per_day',
      image_url TEXT DEFAULT ''
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS buses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      bus_type TEXT NOT NULL,
      total_seats INTEGER NOT NULL,
      base_price REAL NOT NULL,
      from_city TEXT NOT NULL,
      to_city TEXT NOT NULL,
      departure_time TEXT NOT NULL
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_type TEXT NOT NULL,
      vehicle_id INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      seats_booked INTEGER NOT NULL DEFAULT 1,
      total_price REAL NOT NULL,
      advance_paid REAL NOT NULL,
      payment_status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const carCount = await get("SELECT COUNT(*) as count FROM cars");
  if (!carCount || carCount.count === 0) {
    await run(
      `INSERT INTO cars (name, seater, price_per_day, fixed_price, pricing_model, image_url) VALUES
       ('Swift Dzire', 4, 1800, 6500, 'per_day', 'https://images.unsplash.com/photo-1549924231-f129b911e442?w=800'),
       ('Innova Crysta', 7, 3200, 12000, 'per_day', 'https://images.unsplash.com/photo-1619767886558-efdc259cde1a?w=800'),
       ('Tempo Traveller', 12, 5500, 20000, 'fixed', 'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?w=800')`
    );
  }

  const busCount = await get("SELECT COUNT(*) as count FROM buses");
  if (!busCount || busCount.count === 0) {
    await run(
      `INSERT INTO buses (name, bus_type, total_seats, base_price, from_city, to_city, departure_time) VALUES
       ('RedLine Express', 'AC Sleeper', 36, 1200, 'Delhi', 'Jaipur', '22:00'),
       ('City Connect', 'AC Seater', 40, 850, 'Bangalore', 'Chennai', '21:30'),
       ('Night Rider', 'Non-AC Sleeper', 30, 700, 'Lucknow', 'Varanasi', '23:15')`
    );
  }
}
