import React, { useEffect, useState, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, useMap } from 'react-leaflet'
import { Map, Navigation, Plane, Radio, Layers, Target, TrendingUp } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { getFlights, getCorridorTraffic } from '../lib/api'

// Fix Leaflet icon paths
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
})

// Airport coordinates database
const AIRPORTS = {
  BOM: { name: 'Mumbai', lat: 19.0896, lng: 72.8656, code: 'BOM' },
  DEL: { name: 'Delhi', lat: 28.5562, lng: 77.1000, code: 'DEL' },
  BLR: { name: 'Bangalore', lat: 12.9716, lng: 77.5946, code: 'BLR' },
  MAA: { name: 'Chennai', lat: 12.9941, lng: 80.1709, code: 'MAA' },
  CCU: { name: 'Kolkata', lat: 22.6547, lng: 88.4467, code: 'CCU' },
  HYD: { name: 'Hyderabad', lat: 17.2403, lng: 78.4294, code: 'HYD' },
  AMD: { name: 'Ahmedabad', lat: 23.0726, lng: 72.6263, code: 'AMD' },
  COK: { name: 'Kochi', lat: 10.1520, lng: 76.4019, code: 'COK' },
  GOI: { name: 'Goa', lat: 15.3808, lng: 73.8314, code: 'GOI' },
  PNQ: { name: 'Pune', lat: 18.5822, lng: 73.9197, code: 'PNQ' },
}

// Create custom plane icon with rotation
const createPlaneIcon = (heading = 0, isSelected = false, isTraffic = false) => {
  const color = isSelected ? '#3B82F6' : isTraffic ? '#FCD34D' : '#9CA3AF'
  const size = isSelected ? 28 : 20
  
  return L.divIcon({
    html: `
      <div style="
        transform: rotate(${heading}deg);
        transition: transform 0.5s ease;
      ">
        <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" xmlns="http://www.w3.org/2000/svg">
          <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>
        </svg>
      </div>
    `,
    className: 'custom-plane-icon',
    iconSize: [size, size],
    iconAnchor: [size/2, size/2],
  })
}

// Create airport marker icon
const createAirportIcon = (isOrigin = false) => {
  const color = isOrigin ? '#10B981' : '#EF4444'
  return L.divIcon({
    html: `
      <div style="
        background: ${color};
        width: 24px;
        height: 24px;
        border-radius: 50%;
        border: 3px solid white;
        box-shadow: 0 2px 6px rgba(0,0,0,0.4);
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        <div style="
          width: 10px;
          height: 10px;
          background: white;
          border-radius: 50%;
        "></div>
      </div>
    `,
    className: 'custom-airport-icon',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  })
}

// Component to fit map bounds
function FitBounds({ bounds }) {
  const map = useMap()
  
  useEffect(() => {
    if (bounds) {
      map.fitBounds(bounds, { padding: [50, 50] })
    }
  }, [bounds, map])
  
  return null
}

// Main MapView component
const MapView = ({ route, isDarkMode = false }) => {
  const [isClient, setIsClient] = useState(false)
  const [selectedFlight, setSelectedFlight] = useState(null)
  const [routeFlights, setRouteFlights] = useState([])
  const [corridorTraffic, setCorridorTraffic] = useState([])
  const [loading, setLoading] = useState(true)
  const [showPredictions, setShowPredictions] = useState(true)
  const [showTraffic, setShowTraffic] = useState(true)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const refreshIntervalRef = useRef(null)

  const themeClasses = {
    bg: isDarkMode ? 'bg-gray-900' : 'bg-gray-50',
    bgSecondary: isDarkMode ? 'bg-gray-800' : 'bg-white',
    text: isDarkMode ? 'text-white' : 'text-gray-900',
    textSecondary: isDarkMode ? 'text-gray-400' : 'text-gray-600',
    border: isDarkMode ? 'border-gray-700' : 'border-gray-200',
  }

  const origin = AIRPORTS[route.origin]
  const destination = AIRPORTS[route.destination]

  useEffect(() => {
    setIsClient(true)
  }, [])

  // Fetch flight data
  const fetchFlightData = async () => {
    try {
      setLoading(true)
      
      // Get route flights
      const flightsResponse = await getFlights(route.origin, route.destination)
      const flights = Array.isArray(flightsResponse) ? flightsResponse : (flightsResponse.flights || [])
      
      // FIX 4: Safe progress-based filtering
      const airborne = flights.filter(f =>
        f.position &&
        Number.isFinite(f.position.progress) &&
        f.position.progress > 0 &&
        f.position.progress < 100
      )
      
      setRouteFlights(airborne)
      
      // Select first airborne flight as default
      if (airborne.length > 0 && !selectedFlight) {
        setSelectedFlight(airborne[0])
      }
      
      // Get corridor traffic if enabled
      if (showTraffic) {
        const trafficResponse = await getCorridorTraffic(route.origin, route.destination, 80)
        const traffic = trafficResponse.flights || []
        
        // Filter out selected route flights
        const otherTraffic = traffic.filter(t => 
          !airborne.some(f => f.flight_id === t.flight_id)
        )
        
        setCorridorTraffic(otherTraffic)
      }
      
    } catch (error) {
      console.error('Error fetching flight data:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchFlightData()
  }, [route.origin, route.destination, showTraffic])

  // Auto-refresh every 60 seconds
  useEffect(() => {
    if (autoRefresh) {
      refreshIntervalRef.current = setInterval(fetchFlightData, 60000)
    } else {
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current)
      }
    }
    
    return () => {
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current)
      }
    }
  }, [autoRefresh, route])

  if (!isClient) {
    return (
      <motion.div 
        className={`${themeClasses.bgSecondary} rounded-lg p-6 border ${themeClasses.border}`}
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
      >
        <div className="flex items-center space-x-3 mb-6">
          <Map className="w-5 h-5 text-green-400" />
          <h3 className={`text-lg font-semibold ${themeClasses.text}`}>Live Route Map</h3>
        </div>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <Map className="w-12 h-12 mx-auto mb-3 animate-pulse text-blue-400" />
            <p className={themeClasses.textSecondary}>Loading map...</p>
          </div>
        </div>
      </motion.div>
    )
  }

  // Calculate map bounds to show all relevant points
  const calculateBounds = () => {
    const points = [
      [origin.lat, origin.lng],
      [destination.lat, destination.lng]
    ]
    
    // Add flight positions
    if (selectedFlight?.position) {
      points.push([selectedFlight.position.lat, selectedFlight.position.lon])
    }
    
    routeFlights.forEach(f => {
      if (f.position) {
        points.push([f.position.lat, f.position.lon])
      }
    })
    
    return points
  }

  const bounds = calculateBounds()
  const centerLat = (origin.lat + destination.lat) / 2
  const centerLng = (origin.lng + destination.lng) / 2

  // Calculate route distance
  const distance = Math.round(
    111 * Math.sqrt(
      Math.pow(destination.lat - origin.lat, 2) + 
      Math.pow(destination.lng - origin.lng, 2)
    )
  )

  // Flight path polyline
  const flightPath = [
    [origin.lat, origin.lng],
    [destination.lat, destination.lng],
  ]

  // FIX 3: Correct corridor path for visualization
  const corridorPath = [
    [origin.lat, origin.lng],
    [destination.lat, destination.lng]
  ]

  return (
    <motion.div 
      className={`${themeClasses.bgSecondary} rounded-lg p-6 border ${themeClasses.border} hover:${isDarkMode ? 'border-gray-600' : 'border-gray-300'} transition-colors`}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, delay: 0.3 }}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-3">
          <Map className="w-5 h-5 text-green-400" />
          <div>
            <h3 className={`text-lg font-semibold ${themeClasses.text}`}>Live Flight Tracking</h3>
            <p className={`text-sm ${themeClasses.textSecondary}`}>
              {origin.name} → {destination.name}
            </p>
          </div>
        </div>
        
        <div className="flex items-center space-x-4 text-sm">
          <div className="flex items-center space-x-2">
            <div className={`w-2 h-2 rounded-full ${loading ? 'bg-yellow-500' : 'bg-green-500'} animate-pulse`}></div>
            <span className={themeClasses.textSecondary}>
              {loading ? 'Updating...' : 'Live'}
            </span>
          </div>
          <div className="flex items-center space-x-1">
            <Navigation className="w-4 h-4 text-blue-400" />
            <span className={themeClasses.textSecondary}>~{distance} km</span>
          </div>
          <div className="flex items-center space-x-1">
            <Plane className="w-4 h-4 text-blue-400" />
            <span className={themeClasses.textSecondary}>{routeFlights.length} airborne</span>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex space-x-2">
          <button
            onClick={() => setShowPredictions(!showPredictions)}
            className={`px-3 py-1 rounded-lg text-xs transition-colors ${
              showPredictions
                ? 'bg-purple-600 text-white'
                : `${themeClasses.border} border ${themeClasses.text}`
            }`}
          >
            <TrendingUp className="w-3 h-3 inline mr-1" />
            Predictions
          </button>
          
          <button
            onClick={() => setShowTraffic(!showTraffic)}
            className={`px-3 py-1 rounded-lg text-xs transition-colors ${
              showTraffic
                ? 'bg-yellow-600 text-white'
                : `${themeClasses.border} border ${themeClasses.text}`
            }`}
          >
            <Layers className="w-3 h-3 inline mr-1" />
            Traffic ({corridorTraffic.length})
          </button>
          
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-3 py-1 rounded-lg text-xs transition-colors ${
              autoRefresh
                ? 'bg-green-600 text-white'
                : `${themeClasses.border} border ${themeClasses.text}`
            }`}
          >
            <Radio className="w-3 h-3 inline mr-1" />
            Auto-refresh
          </button>
        </div>

        {/* Flight selector */}
        {routeFlights.length > 0 && (
          <select
            value={selectedFlight?.flight_id || ''}
            onChange={(e) => {
              const flight = routeFlights.find(f => f.flight_id === e.target.value)
              setSelectedFlight(flight)
            }}
            className={`${themeClasses.bgSecondary} border ${themeClasses.border} rounded-lg px-3 py-1 text-sm ${themeClasses.text}`}
          >
            {routeFlights.map(flight => (
              <option key={flight.flight_id} value={flight.flight_id}>
                {flight.flight_id} - {flight.position?.progress}% complete
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Airport Info Cards */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className={`${isDarkMode ? 'bg-gray-700/50' : 'bg-gray-100/50'} rounded-lg p-3`}>
          <div className="flex items-center space-x-2 mb-1">
            <div className="w-3 h-3 bg-green-500 rounded-full"></div>
            <span className={`text-sm font-medium ${themeClasses.text}`}>Origin</span>
          </div>
          <p className="text-green-400 font-semibold">{origin.name}</p>
          <p className={`text-xs ${themeClasses.textSecondary}`}>{origin.code}</p>
        </div>
        
        <div className={`${isDarkMode ? 'bg-gray-700/50' : 'bg-gray-100/50'} rounded-lg p-3`}>
          <div className="flex items-center space-x-2 mb-1">
            <div className="w-3 h-3 bg-red-500 rounded-full"></div>
            <span className={`text-sm font-medium ${themeClasses.text}`}>Destination</span>
          </div>
          <p className="text-red-400 font-semibold">{destination.name}</p>
          <p className={`text-xs ${themeClasses.textSecondary}`}>{destination.code}</p>
        </div>
      </div>

      {/* Map Container */}
      <div className="h-[500px] rounded-lg overflow-hidden border border-gray-700 relative">
        <MapContainer
          center={[centerLat, centerLng]}
          zoom={6}
          style={{ height: '100%', width: '100%' }}
          zoomControl={true}
          attributionControl={false}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          
          <FitBounds bounds={bounds} />
          
          {/* Route Line */}
          <Polyline 
            positions={flightPath} 
            color="#3B82F6" 
            weight={2} 
            opacity={0.5} 
            dashArray="10, 10" 
          />
          
          {/* FIX 3: Correct corridor visualization as buffered polyline */}
          {showTraffic && (
            <Polyline
              positions={corridorPath}
              color="#FCD34D"
              weight={80}
              opacity={0.08}
            />
          )}
          
          {/* Origin Airport */}
          <Marker 
            position={[origin.lat, origin.lng]} 
            icon={createAirportIcon(true)}
          >
            <Popup>
              <div className="text-center">
                <h3 className="font-semibold text-green-600">{origin.name} Airport</h3>
                <p className="text-sm text-gray-600">{origin.code}</p>
                <p className="text-xs text-gray-500">Origin</p>
              </div>
            </Popup>
          </Marker>
          
          {/* Destination Airport */}
          <Marker 
            position={[destination.lat, destination.lng]} 
            icon={createAirportIcon(false)}
          >
            <Popup>
              <div className="text-center">
                <h3 className="font-semibold text-red-600">{destination.name} Airport</h3>
                <p className="text-sm text-gray-600">{destination.code}</p>
                <p className="text-xs text-gray-500">Destination</p>
              </div>
            </Popup>
          </Marker>
          
          {/* Selected Flight */}
          {selectedFlight?.position && (
            <>
              <Marker
                position={[selectedFlight.position.lat, selectedFlight.position.lon]}
                icon={createPlaneIcon(selectedFlight.position.heading, true, false)}
              >
                <Popup>
                  <div className="min-w-[200px]">
                    <h3 className="font-semibold text-blue-600 mb-2">
                      {selectedFlight.flight_id} - {selectedFlight.airline}
                    </h3>
                    <div className="space-y-1 text-sm">
                      <p><strong>Route:</strong> {selectedFlight.route}</p>
                      <p><strong>Progress:</strong> {selectedFlight.position.progress}%</p>
                      <p><strong>Altitude:</strong> {selectedFlight.position.altitude.toLocaleString()} ft</p>
                      <p><strong>Speed:</strong> {selectedFlight.position.speed} km/h</p>
                      <p><strong>Heading:</strong> {selectedFlight.position.heading}°</p>
                      <p><strong>Status:</strong> <span className="text-green-600">{selectedFlight.status}</span></p>
                    </div>
                  </div>
                </Popup>
              </Marker>
              
              {/* FIX 5: Safe predicted path check */}
              {showPredictions && Array.isArray(selectedFlight.predicted_path) && selectedFlight.predicted_path.length > 0 && (
                <Polyline
                  positions={selectedFlight.predicted_path.map(p => [p.lat, p.lon])}
                  color="#A78BFA"
                  weight={2}
                  opacity={0.6}
                  dashArray="5, 10"
                />
              )}
            </>
          )}
          
          {/* Other Route Flights */}
          {routeFlights
            .filter(f => f.flight_id !== selectedFlight?.flight_id)
            .map(flight => (
              flight.position && (
                <Marker
                  key={flight.flight_id}
                  position={[flight.position.lat, flight.position.lon]}
                  icon={createPlaneIcon(flight.position.heading, false, false)}
                  eventHandlers={{
                    click: () => setSelectedFlight(flight)
                  }}
                >
                  <Popup>
                    <div>
                      <h4 className="font-semibold">{flight.flight_id}</h4>
                      <p className="text-sm">Progress: {flight.position.progress}%</p>
                      <p className="text-sm">Alt: {flight.position.altitude.toLocaleString()} ft</p>
                    </div>
                  </Popup>
                </Marker>
              )
            ))
          }
          
          {/* Corridor Traffic */}
          {showTraffic && corridorTraffic.map(traffic => (
            traffic.position && (
              <Marker
                key={traffic.flight_id}
                position={[traffic.position.lat, traffic.position.lon]}
                icon={createPlaneIcon(traffic.position.heading, false, true)}
              >
                <Popup>
                  <div>
                    <h4 className="font-semibold text-yellow-600">{traffic.flight_id}</h4>
                    <p className="text-sm">{traffic.origin} → {traffic.destination}</p>
                    <p className="text-sm">{traffic.airline}</p>
                    <p className="text-xs text-gray-500">Nearby Traffic</p>
                  </div>
                </Popup>
              </Marker>
            )
          ))}
        </MapContainer>
        
        {/* Loading Overlay */}
        <AnimatePresence>
          {loading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute top-4 right-4 bg-blue-600 text-white px-3 py-2 rounded-lg shadow-lg flex items-center space-x-2 z-[1000]"
            >
              <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
              <span className="text-sm">Updating positions...</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Legend */}
      <div className={`mt-4 p-4 ${isDarkMode ? 'bg-gray-700/50' : 'bg-gray-100/50'} rounded-lg`}>
        <div className="flex items-center justify-between flex-wrap gap-4 text-sm">
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 bg-blue-500 rounded"></div>
              <span className={themeClasses.textSecondary}>Selected Flight</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 bg-gray-500 rounded"></div>
              <span className={themeClasses.textSecondary}>Route Traffic</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 bg-yellow-500 rounded"></div>
              <span className={themeClasses.textSecondary}>Nearby Traffic</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 bg-purple-400 rounded"></div>
              <span className={themeClasses.textSecondary}>Predicted Path</span>
            </div>
          </div>
          
          {selectedFlight && (
            <div className={`${themeClasses.text} font-medium`}>
              Tracking: {selectedFlight.flight_id} • 
              Progress: {selectedFlight.position?.progress}% • 
              {selectedFlight.position?.elapsed_minutes}min elapsed
            </div>
          )}
        </div>
      </div>

      {/* Flight Info Panel */}
      {selectedFlight && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mt-4 p-4 ${isDarkMode ? 'bg-blue-900/20' : 'bg-blue-50'} border ${isDarkMode ? 'border-blue-800' : 'border-blue-200'} rounded-lg`}
        >
          <div className="flex items-center space-x-2 mb-3">
            <Target className="w-4 h-4 text-blue-400" />
            <h4 className={`font-medium ${themeClasses.text}`}>
              Live Tracking: {selectedFlight.flight_id}
            </h4>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className={themeClasses.textSecondary}>Airline</p>
              <p className={`font-semibold ${themeClasses.text}`}>{selectedFlight.airline}</p>
            </div>
            <div>
              <p className={themeClasses.textSecondary}>Status</p>
              <p className="font-semibold text-green-500">{selectedFlight.status}</p>
            </div>
            <div>
              <p className={themeClasses.textSecondary}>Altitude</p>
              <p className={`font-semibold ${themeClasses.text}`}>
                {selectedFlight.position?.altitude.toLocaleString()} ft
              </p>
            </div>
            <div>
              <p className={themeClasses.textSecondary}>Speed</p>
              <p className={`font-semibary ${themeClasses.text}`}>
                {selectedFlight.position?.speed} km/h
              </p>
            </div>
          </div>
          
          {/* Progress Bar */}
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className={themeClasses.textSecondary}>Flight Progress</span>
              <span className={`font-semibold ${themeClasses.text}`}>
                {selectedFlight.position?.progress}%
              </span>
            </div>
            <div className={`w-full ${isDarkMode ? 'bg-gray-700' : 'bg-gray-300'} rounded-full h-2`}>
              <motion.div
                className="bg-blue-500 h-2 rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${selectedFlight.position?.progress}%` }}
                transition={{ duration: 0.5 }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </motion.div>
  )
}

export default MapView
