// Enhanced API functions with proper URL configuration
// Supports both local development and production deployment

const BASE_URL = import.meta.env.VITE_API_URL || 'https://flight-backend-repo.onrender.com'

console.log('🌐 API Base URL:', BASE_URL)

// FIX 1: Normalized API call handler - cleaner error handling
const apiCall = async (endpoint, options = {}) => {
  const url = `${BASE_URL}${endpoint}`
  console.log(`📡 API Call: ${url}`)

  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  })

  const data = await response.json()

  if (!response.ok) {
    throw new Error(data.error || `HTTP ${response.status}`)
  }

  return data
}

// Get dashboard metrics for a specific route
export const getMetrics = async (origin = 'BOM', destination = 'DEL') => {
  return await apiCall(`/metrics?origin=${origin}&destination=${destination}`)
}

// Get flights for a specific route (includes geospatial data)
export const getFlights = async (origin = 'BOM', destination = 'DEL') => {
  return await apiCall(`/flights?origin=${origin}&destination=${destination}`)
}

// NEW: Get all airborne flights with positions
export const getAirborneFlights = async () => {
  return await apiCall('/flights/airborne')
}

// NEW: Get corridor traffic (flights near a route)
export const getCorridorTraffic = async (origin, destination, bufferKm = 50) => {
  return await apiCall(`/flights/corridor?origin=${origin}&destination=${destination}&buffer=${bufferKm}`)
}

// Get all flights
export const getAllFlights = async () => {
  return await apiCall('/flights/all')
}

// Get airport slot congestion data
export const getSlots = async (airport = 'BOM') => {
  return await apiCall(`/slots?airport=${airport}`)
}

// Reschedule a flight and get impact analysis
export const rescheduleFlights = async (flightId, minutesShift) => {
  return await apiCall(
    `/reschedule?flight_id=${flightId}&minutes_shift=${minutesShift}`,
    { method: 'POST' }
  )
}

// Ask natural language questions about flight data
export const askQuestion = async (query, origin = 'BOM', destination = 'DEL') => {
  const encodedQuery = encodeURIComponent(query)
  return await apiCall(
    `/qa?query=${encodedQuery}&origin=${origin}&destination=${destination}`
  )
}

// Health check to verify backend connection
export const healthCheck = async () => {
  return await apiCall('/health')
}

// FIX 2: ML Model Prediction with correct payload format (lowercase keys)
export const predictDelay = async (from, to, scheduledTime) => {
  try {
    const response = await fetch(`${BASE_URL}/hf-predict`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to,
        std: scheduledTime
      })
    })
    
    if (!response.ok) {
      throw new Error(`ML prediction failed: ${response.status}`)
    }
    
    const data = await response.json()
    
    if (data.error) {
      throw new Error(data.error)
    }
    
    return {
      ok: true,
      probability: data.delay_probability || 0,
      details: data.prediction_details || {}
    }
  } catch (error) {
    console.error('ML Prediction error:', error)
    return {
      ok: false,
      error: error.message,
      probability: null
    }
  }
}

// Force refresh backend cache
export const forceRefresh = async () => {
  return await apiCall('/refresh', { method: 'POST' })
}

export default {
  getMetrics,
  getFlights,
  getAirborneFlights,
  getCorridorTraffic,
  getAllFlights,
  getSlots,
  rescheduleFlights,
  askQuestion,
  healthCheck,
  predictDelay,
  forceRefresh
}
