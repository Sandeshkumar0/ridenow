import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import './App.css'

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:4000/api'
const WEEK_DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function monthLabel(dateObj) {
  const month = dateObj.toLocaleDateString('en-IN', { month: 'long' })
  return `${month}, ${dateObj.getFullYear()}`
}

function getDaysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate()
}

function toYMD(year, monthIndex, day) {
  const yyyy = String(year)
  const mm = String(monthIndex + 1).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

async function fetchJSON(url, options = {}) {
  const response = await fetch(url, options)
  const data = await response.json()
  if (!response.ok) {
    throw new Error(data.message || 'Request failed')
  }
  return data
}

function Calendar({ monthDate, daysMap, selectedDay, onPrevious, onNext, onSelectDay }) {
  const year = monthDate.getFullYear()
  const monthIndex = monthDate.getMonth()

  const cells = useMemo(() => {
    const firstDay = new Date(year, monthIndex, 1).getDay()
    const currentMonthDays = getDaysInMonth(year, monthIndex)
    const previousMonthDays = getDaysInMonth(year, monthIndex - 1)

    const result = []

    for (let i = firstDay - 1; i >= 0; i -= 1) {
      result.push({ day: previousMonthDays - i, type: 'prev', status: 'none' })
    }

    for (let day = 1; day <= currentMonthDays; day += 1) {
      result.push({ day, type: 'current', status: daysMap?.[day] || 'green' })
    }

    while (result.length < 42) {
      result.push({ day: result.length - (firstDay + currentMonthDays) + 1, type: 'next', status: 'none' })
    }

    return result
  }, [year, monthIndex, daysMap])

  return (
    <div className="calendar-shell">
      <div className="calendar-head">
        <h4>{monthLabel(monthDate)}</h4>
        <div className="calendar-nav">
          <button type="button" className="icon-btn" onClick={onPrevious} aria-label="Previous month">
            ?
          </button>
          <button type="button" className="icon-btn" onClick={onNext} aria-label="Next month">
            ?
          </button>
        </div>
      </div>

      <div className="weekday-row">
        {WEEK_DAYS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>

      <div className="date-grid">
        {cells.map((cell, index) => {
          const isCurrent = cell.type === 'current'
          const isSelected = isCurrent && selectedDay === cell.day
          return (
            <button
              type="button"
              key={`${cell.type}-${cell.day}-${index}`}
              className={`date-cell ${cell.type} ${isSelected ? 'selected' : ''}`}
              onClick={() => isCurrent && onSelectDay?.(cell.day, cell.status)}
            >
              <span className="date-number">{cell.day}</span>
              {isCurrent ? <small className={`status-dot ${cell.status}`} /> : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function HomePage() {
  const [homeContent, setHomeContent] = useState({ offers: [], features: [] })
  const [status, setStatus] = useState('Loading home content...')

  useEffect(() => {
    fetchJSON(`${API_BASE}/home-content`)
      .then((data) => {
        setHomeContent(data)
        setStatus('')
      })
      .catch((error) => setStatus(error.message))
  }, [])

  return (
    <>
      <section className="hero">
        <h1>Book Bus and Car Rentals in Minutes</h1>
        <p>Fast booking, live availability calendar, and simple advance payment.</p>
        <div className="quick-actions">
          <article className="quick-card">
            <h3>Book Bus Seat</h3>
            <p>Check seat availability and confirm your bus ticket quickly.</p>
            <Link className="quick-link" to="/bus">
              Go To Bus Booking
            </Link>
          </article>
          <article className="quick-card">
            <h3>Car Rental</h3>
            <p>Pick your car, view date slots, and reserve instantly.</p>
            <Link className="quick-link" to="/cars">
              Go To Car Rental
            </Link>
          </article>
        </div>
        <div className="cards">
          {homeContent.offers.map((offer) => (
            <article className="card" key={offer}>
              <strong>Offer</strong>
              <p>{offer}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="features">
        <h2>Why RideNow</h2>
        <div className="cards">
          {homeContent.features.map((feature) => (
            <article className="card" key={feature}>
              <strong>Feature</strong>
              <p>{feature}</p>
            </article>
          ))}
        </div>
        {status ? <p className="status">{status}</p> : null}
      </section>
    </>
  )
}

function CarsPage() {
  const [cars, setCars] = useState([])
  const [selectedCarId, setSelectedCarId] = useState(null)
  const [carMonth, setCarMonth] = useState(() => new Date())
  const [selectedCarDay, setSelectedCarDay] = useState(null)
  const [carAvailability, setCarAvailability] = useState({})
  const [carStatus, setCarStatus] = useState('Loading cars...')
  const [carForm, setCarForm] = useState({
    customerName: '',
    mobile: '',
    startDate: '',
    endDate: '',
    advanceAmount: '',
  })

  const selectedCar = useMemo(() => cars.find((car) => car.id === selectedCarId), [cars, selectedCarId])

  useEffect(() => {
    fetchJSON(`${API_BASE}/cars`)
      .then((data) => {
        setCars(data)
        setCarStatus('')
      })
      .catch((error) => setCarStatus(error.message))
  }, [])

  useEffect(() => {
    if (!selectedCarId) return
    const year = carMonth.getFullYear()
    const month = carMonth.getMonth() + 1
    fetchJSON(`${API_BASE}/cars/${selectedCarId}/availability?year=${year}&month=${month}`)
      .then((data) => {
        setCarAvailability(data.days || {})
        setCarStatus('Green dot = available, Red dot = booked')
      })
      .catch((error) => setCarStatus(error.message))
  }, [selectedCarId, carMonth])

  async function submitCarBooking(event) {
    event.preventDefault()
    if (!selectedCarId) return

    const confirmPay = window.confirm(`Proceed to payment gateway for advance Rs ${carForm.advanceAmount}?`)
    if (!confirmPay) return

    try {
      const data = await fetchJSON(`${API_BASE}/cars/${selectedCarId}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...carForm,
          advanceAmount: Number(carForm.advanceAmount),
        }),
      })
      setCarStatus(`Booked. ID ${data.bookingId}. Total Rs ${data.totalPrice}. Pending Rs ${data.pendingAmount}`)
      setCarForm({ customerName: '', mobile: '', startDate: '', endDate: '', advanceAmount: '' })
      const year = carMonth.getFullYear()
      const month = carMonth.getMonth() + 1
      const availability = await fetchJSON(`${API_BASE}/cars/${selectedCarId}/availability?year=${year}&month=${month}`)
      setCarAvailability(availability.days || {})
      setSelectedCarDay(null)
    } catch (error) {
      setCarStatus(error.message)
    }
  }

  function handleCarDaySelect(day) {
    const selectedDate = toYMD(carMonth.getFullYear(), carMonth.getMonth(), day)
    setSelectedCarDay(day)
    setCarForm((prev) => {
      if (!prev.startDate || prev.startDate === prev.endDate) {
        return { ...prev, startDate: selectedDate, endDate: selectedDate }
      }
      return { ...prev, endDate: selectedDate }
    })
  }

  return (
    <section className="module">
      <h2>Car Rental</h2>
      <p>Select a car, check date-wise availability, then book with advance payment.</p>

      <div className="list-grid">
        {cars.map((car) => (
          <article className="list-item" key={car.id}>
            <img src={car.image_url} alt={car.name} />
            <h3>{car.name}</h3>
            <p>{car.seater} Seater</p>
            <p>Pricing: {car.pricing_model === 'fixed' ? 'Fixed' : 'Per Day'}</p>
            <p>Rs {car.pricing_model === 'fixed' ? car.fixed_price : car.price_per_day}</p>
            <button
              onClick={() => {
                setSelectedCarId(car.id)
                setSelectedCarDay(null)
              }}
            >
              Check Availability
            </button>
          </article>
        ))}
      </div>

      {selectedCar ? (
        <div className="booking-panel">
          <h3>{selectedCar.name} Booking</h3>
          <Calendar
            monthDate={carMonth}
            daysMap={carAvailability}
            selectedDay={selectedCarDay}
            onPrevious={() => setCarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
            onNext={() => setCarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
            onSelectDay={handleCarDaySelect}
          />

          <form className="booking-form" onSubmit={submitCarBooking}>
            <input
              type="text"
              value={carForm.customerName}
              onChange={(event) => setCarForm({ ...carForm, customerName: event.target.value })}
              placeholder="Customer Name"
              required
            />
            <input
              type="tel"
              value={carForm.mobile}
              onChange={(event) => setCarForm({ ...carForm, mobile: event.target.value })}
              placeholder="Mobile Number"
              required
            />
            <label>
              Start Date
              <input
                type="date"
                value={carForm.startDate}
                onChange={(event) => setCarForm({ ...carForm, startDate: event.target.value })}
                required
              />
            </label>
            <label>
              End Date
              <input
                type="date"
                value={carForm.endDate}
                onChange={(event) => setCarForm({ ...carForm, endDate: event.target.value })}
                required
              />
            </label>
            <input
              type="number"
              min="1"
              value={carForm.advanceAmount}
              onChange={(event) => setCarForm({ ...carForm, advanceAmount: event.target.value })}
              placeholder="Advance Amount (Rs)"
              required
            />
            <button type="submit">Pay Advance and Book Car</button>
          </form>
        </div>
      ) : null}

      <p className="status">{carStatus}</p>
    </section>
  )
}

function BusPage() {
  const [buses, setBuses] = useState([])
  const [selectedBusId, setSelectedBusId] = useState(null)
  const [busMonth, setBusMonth] = useState(() => new Date())
  const [selectedBusDay, setSelectedBusDay] = useState(null)
  const [busAvailability, setBusAvailability] = useState({})
  const [busStatus, setBusStatus] = useState('Loading buses...')
  const [busForm, setBusForm] = useState({
    customerName: '',
    mobile: '',
    journeyDate: '',
    seats: 1,
    advanceAmount: '',
  })

  const selectedBus = useMemo(() => buses.find((bus) => bus.id === selectedBusId), [buses, selectedBusId])

  useEffect(() => {
    fetchJSON(`${API_BASE}/buses`)
      .then((data) => {
        setBuses(data)
        setBusStatus('')
      })
      .catch((error) => setBusStatus(error.message))
  }, [])

  useEffect(() => {
    if (!selectedBusId) return
    const year = busMonth.getFullYear()
    const month = busMonth.getMonth() + 1
    fetchJSON(`${API_BASE}/buses/${selectedBusId}/availability?year=${year}&month=${month}`)
      .then((data) => {
        setBusAvailability(data.days || {})
        setBusStatus('Green dot = seats available, Red dot = full')
      })
      .catch((error) => setBusStatus(error.message))
  }, [selectedBusId, busMonth])

  async function submitBusBooking(event) {
    event.preventDefault()
    if (!selectedBusId) return

    const confirmPay = window.confirm(`Proceed to payment gateway for advance Rs ${busForm.advanceAmount}?`)
    if (!confirmPay) return

    try {
      const data = await fetchJSON(`${API_BASE}/buses/${selectedBusId}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...busForm,
          seats: Number(busForm.seats),
          advanceAmount: Number(busForm.advanceAmount),
        }),
      })
      setBusStatus(`Booked. ID ${data.bookingId}. Total Rs ${data.totalPrice}. Pending Rs ${data.pendingAmount}`)
      setBusForm({ customerName: '', mobile: '', journeyDate: '', seats: 1, advanceAmount: '' })
      const year = busMonth.getFullYear()
      const month = busMonth.getMonth() + 1
      const availability = await fetchJSON(`${API_BASE}/buses/${selectedBusId}/availability?year=${year}&month=${month}`)
      setBusAvailability(availability.days || {})
      setSelectedBusDay(null)
    } catch (error) {
      setBusStatus(error.message)
    }
  }

  function handleBusDaySelect(day) {
    const selectedDate = toYMD(busMonth.getFullYear(), busMonth.getMonth(), day)
    setSelectedBusDay(day)
    setBusForm((prev) => ({ ...prev, journeyDate: selectedDate }))
  }

  return (
    <section className="module">
      <h2>Bus Booking</h2>
      <p>RedBus style starter flow: choose bus, date, seats and book instantly.</p>

      <div className="list-grid">
        {buses.map((bus) => (
          <article className="list-item" key={bus.id}>
            <h3>{bus.name}</h3>
            <p>{bus.bus_type}</p>
            <p>
              {bus.from_city} to {bus.to_city} at {bus.departure_time}
            </p>
            <p>
              {bus.total_seats} Seats | Rs {bus.base_price} per seat
            </p>
            <button
              onClick={() => {
                setSelectedBusId(bus.id)
                setSelectedBusDay(null)
              }}
            >
              Check Availability
            </button>
          </article>
        ))}
      </div>

      {selectedBus ? (
        <div className="booking-panel">
          <h3>{selectedBus.name} Booking</h3>
          <Calendar
            monthDate={busMonth}
            daysMap={busAvailability}
            selectedDay={selectedBusDay}
            onPrevious={() => setBusMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
            onNext={() => setBusMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
            onSelectDay={handleBusDaySelect}
          />

          <form className="booking-form" onSubmit={submitBusBooking}>
            <input
              type="text"
              value={busForm.customerName}
              onChange={(event) => setBusForm({ ...busForm, customerName: event.target.value })}
              placeholder="Customer Name"
              required
            />
            <input
              type="tel"
              value={busForm.mobile}
              onChange={(event) => setBusForm({ ...busForm, mobile: event.target.value })}
              placeholder="Mobile Number"
              required
            />
            <label>
              Journey Date
              <input
                type="date"
                value={busForm.journeyDate}
                onChange={(event) => setBusForm({ ...busForm, journeyDate: event.target.value })}
                required
              />
            </label>
            <label>
              Seats
              <input
                type="number"
                min="1"
                value={busForm.seats}
                onChange={(event) => setBusForm({ ...busForm, seats: event.target.value })}
                required
              />
            </label>
            <input
              type="number"
              min="1"
              value={busForm.advanceAmount}
              onChange={(event) => setBusForm({ ...busForm, advanceAmount: event.target.value })}
              placeholder="Advance Amount (Rs)"
              required
            />
            <button type="submit">Pay Advance and Book Bus</button>
          </form>
        </div>
      ) : null}

      <p className="status">{busStatus}</p>
    </section>
  )
}

function AboutPage() {
  return (
    <section className="module small">
      <h2>About Us</h2>
      <p>
        RideNow is built as a starter platform for bus and car rentals. You can expand this with login,
        live tracking, coupons, and full payment gateway integration.
      </p>
    </section>
  )
}

function ContactPage() {
  return (
    <section className="module small">
      <h2>Contact Us</h2>
      <p>Phone: +91-90000-00000</p>
      <p>Email: support@ridenow.in</p>
    </section>
  )
}

function Layout() {
  return (
    <>
      <header className="topbar">
        <div className="logo">RideNow</div>
        <nav>
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/bus">Bus</NavLink>
          <NavLink to="/cars">Cars</NavLink>
          <NavLink to="/about">About Us</NavLink>
          <NavLink to="/contact">Contact Us</NavLink>
        </nav>
      </header>

      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/cars" element={<CarsPage />} />
          <Route path="/bus" element={<BusPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  )
}

export default function App() {
  return <Layout />
}
