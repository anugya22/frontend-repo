import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plane, RefreshCw, Clock, MapPin, AlertTriangle, CheckCircle, Wifi, WifiOff, ArrowRight } from 'lucide-react'
import { getFlights, forceRefresh } from '../lib/api'

const LiveFlights = ({ route, isDarkMode = false }) => {
  const [flights, setFlights] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [autoRefresh, setAutoRefresh] = useState(true)

  const themeClasses = {
    bg: isDarkMode ? 'bg-gray-900' : 'bg-gray-50',
    bgSecondary: isDarkMode ? 'bg-gray-800' : 'bg-white',
    text: isDarkMode ? 'text-white' : 'text-gray-900',
    textSecondary: isDarkMode ? 'text-gray-400' : 'text-gray-600',
    border: isDarkMode ? 'border-gray-700' : 'border-gray-200',
    accent: isDarkMode ? 'text-blue-400' : 'text-blue-600',
  }

  const fetchFlights = async () => {
    try {
      setError(null)
      
      // FIX 6: Use single data source - same as MapView
      const routeData = await getFlights(route?.origin || 'BOM', route?.destination || 'DEL')
      const routeFlights = Array.isArray(routeData) ? routeData : (routeData.flights || [])
      
      setFlights(routeFlights)
      setLastUpdated(new Date())
      
    } catch (err) {
      console.error('Error fetching flights:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleForceRefresh = async () => {
    setLoading(true)
    try {
      // Force backend to refresh cache and recalculate positions
      await forceRefresh()
      await fetchFlights()
    } catch (err) {
      setError(err.message)
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchFlights()
  }, [route])

  // Auto refresh every 60 seconds
  useEffect(() => {
    if (!autoRefresh) return
    
    const interval = setInterval(fetchFlights, 60 * 1000)
    return () => clearInterval(interval)
  }, [autoRefresh, route])

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'active':
      case 'en-route':
        return 'text-green-500'
      case 'scheduled':
        return 'text-blue-500'
      case 'delayed':
        return 'text-yellow-500'
      case 'cancelled':
        return 'text-red-500'
      case 'landed':
        return 'text-gray-500'
      default:
        return themeClasses.textSecondary
    }
  }

  const getDelayColor = (delay) => {
    if (delay <= 5) return 'text-green-500'
    if (delay <= 15) return 'text-yellow-500'
    return 'text-red-500'
  }

  const FlightCard = ({ flight, index }) => (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
      className={`${themeClasses.bgSecondary} rounded-lg p-4 ${themeClasses.border} border hover:shadow-lg transition-all duration-200`}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-3">
          <div className="bg-blue-600 text-white px-3 py-1 rounded-full text-sm font-bold">
            {flight.flight_id}
          </div>
          {flight.is_live && (
            <div className="flex items-center space-x-1 text-green-500 text-xs">
              <Wifi className="w-3 h-3" />
              <span>LIVE</span>
            </div>
          )}
          {/* FIX: Safe progress check */}
          {flight.position && 
           Number.isFinite(flight.position.progress) && 
           flight.position.progress > 0 && 
           flight.position.progress < 100 && (
            <div className="flex items-center space-x-1 text-blue-500 text-xs">
              <Plane className="w-3 h-3" />
              <span>AIRBORNE</span>
            </div>
          )}
        </div>
        
        <div className={`text-sm font-medium ${getStatusColor(flight.status)}`}>
          {flight.status || 'Unknown'}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-3">
        <div>
          <div className={`text-xs ${themeClasses.textSecondary} mb-1`}>FROM</div>
          <div className={`font-semibold ${themeClasses.text}`}>{flight.origin || 'N/A'}</div>
          <div className={`text-sm ${themeClasses.textSecondary}`}>{flight.origin_city || 'Unknown'}</div>
        </div>
        
        <div>
          <div className={`text-xs ${themeClasses.textSecondary} mb-1`}>TO</div>
          <div className={`font-semibold ${themeClasses.text}`}>{flight.destination || 'N/A'}</div>
          <div className={`text-sm ${themeClasses.textSecondary}`}>{flight.destination_city || 'Unknown'}</div>
        </div>
      </div>

      {/* Geospatial Info */}
      {flight.position && (
        <div className={`mb-3 p-2 rounded ${isDarkMode ? 'bg-blue-900/20' : 'bg-blue-50'} border ${isDarkMode ? 'border-blue-800' : 'border-blue-200'}`}>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className={themeClasses.textSecondary}>Progress: </span>
              <span className={`font-semibold ${themeClasses.text}`}>{flight.position.progress}%</span>
            </div>
            <div>
              <span className={themeClasses.textSecondary}>Altitude: </span>
              <span className={`font-semibold ${themeClasses.text}`}>{flight.position.altitude?.toLocaleString() || 0} ft</span>
            </div>
            <div>
              <span className={themeClasses.textSecondary}>Speed: </span>
              <span className={`font-semibold ${themeClasses.text}`}>{flight.position.speed || 0} km/h</span>
            </div>
            <div>
              <span className={themeClasses.textSecondary}>Heading: </span>
              <span className={`font-semibold ${themeClasses.text}`}>{flight.position.heading || 0}°</span>
            </div>
          </div>
          {/* FIX: Safe progress check for progress bar */}
          {Number.isFinite(flight.position.progress) && 
           flight.position.progress > 0 && 
           flight.position.progress < 100 && (
            <div className="mt-2">
              <div className={`w-full ${isDarkMode ? 'bg-gray-700' : 'bg-gray-300'} rounded-full h-1.5`}>
                <div
                  className="bg-blue-500 h-1.5 rounded-full transition-all duration-500"
                  style={{ width: `${flight.position.progress}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <div className={`text-sm ${themeClasses.text}`}>
            <span className={`text-xs ${themeClasses.textSecondary}`}>DEP: </span>
            <span className="font-mono">{flight.scheduled_dep || 'N/A'}</span>
          </div>
          
          <ArrowRight className={`w-4 h-4 ${themeClasses.textSecondary}`} />
          
          <div className={`text-sm ${themeClasses.text}`}>
            <span className={`text-xs ${themeClasses.textSecondary}`}>ARR: </span>
            <span className="font-mono">{flight.scheduled_arr || 'N/A'}</span>
          </div>
        </div>

        <div className="text-right">
          <div className={`text-sm ${themeClasses.text}`}>{flight.airline || 'Unknown'}</div>
          {flight.delay !== undefined && flight.delay > 0 && (
            <div className={`text-xs ${getDelayColor(flight.delay)}`}>
              +{flight.delay}min delay
            </div>
          )}
        </div>
      </div>

      {(flight.gate || flight.terminal) && (
        <div className={`mt-2 pt-2 border-t ${themeClasses.border} flex space-x-4 text-xs ${themeClasses.textSecondary}`}>
          {flight.terminal && <span>Terminal: {flight.terminal}</span>}
          {flight.gate && <span>Gate: {flight.gate}</span>}
        </div>
      )}
    </motion.div>
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className={`${themeClasses.bgSecondary} rounded-lg p-6 ${themeClasses.border} border`}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-3">
            <Plane className="w-6 h-6 text-blue-500" />
            <h2 className={`text-xl font-bold ${themeClasses.text}`}>Live Flight Data</h2>
          </div>
          
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={`p-2 rounded ${autoRefresh ? 'text-green-500' : 'text-gray-400'} hover:bg-gray-100 transition-colors`}
              title={autoRefresh ? 'Auto-refresh ON (60s)' : 'Auto-refresh OFF'}
            >
              {autoRefresh ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            </button>
            
            <button
              onClick={handleForceRefresh}
              disabled={loading}
              className="p-2 rounded hover:bg-gray-100 transition-colors"
              title="Force refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''} ${themeClasses.text}`} />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4 text-sm">
            <span className={themeClasses.textSecondary}>
              Route: <span className={themeClasses.accent}>
                {route?.origin || 'BOM'} → {route?.destination || 'DEL'}
              </span>
            </span>
            
            <span className={themeClasses.textSecondary}>
              Flights: <span className={themeClasses.text}>
                {flights.length}
              </span>
            </span>
            
            {lastUpdated && (
              <span className={themeClasses.textSecondary}>
                Updated: {lastUpdated.toLocaleTimeString('en-IN')}
              </span>
            )}
          </div>
          
          <div className={`text-sm ${error ? 'text-red-500' : 'text-green-500'}`}>
            {error ? 'Connection Error' : autoRefresh ? 'Live Data (60s refresh)' : 'Paused'}
          </div>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className={`${themeClasses.bgSecondary} rounded-lg p-12 ${themeClasses.border} border`}>
          <div className="flex flex-col items-center justify-center space-y-4">
            <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
            <div className={`text-center ${themeClasses.textSecondary}`}>
              <p className="font-medium">Fetching Live Flights...</p>
              <p className="text-sm">Getting real-time data with geospatial positions</p>
            </div>
          </div>
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className={`${themeClasses.bgSecondary} rounded-lg p-8 ${themeClasses.border} border`}>
          <div className="text-center">
            <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-red-500 mb-2">Failed to Load Live Flights</h3>
            <p className={`${themeClasses.textSecondary} mb-4`}>{error}</p>
            
            <div className={`text-sm ${themeClasses.textSecondary} mb-6 p-4 ${isDarkMode ? 'bg-yellow-900/20' : 'bg-yellow-50'} border ${isDarkMode ? 'border-yellow-800' : 'border-yellow-200'} rounded-lg text-left max-w-md mx-auto`}>
              <h4 className={`font-semibold ${isDarkMode ? 'text-yellow-400' : 'text-yellow-800'} mb-2`}>Backend Setup:</h4>
              <ul className={`list-decimal list-inside space-y-1 ${isDarkMode ? 'text-yellow-300' : 'text-yellow-700'}`}>
                <li>Ensure backend is running on Render</li>
                <li>Check environment variables are set</li>
                <li>Verify API endpoints are accessible</li>
                <li>Try manual refresh button</li>
              </ul>
            </div>
            
            <button
              onClick={handleForceRefresh}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Try Again
            </button>
          </div>
        </div>
      )}

      {/* No Flights State */}
      {!loading && !error && flights.length === 0 && (
        <div className={`${themeClasses.bgSecondary} rounded-lg p-8 ${themeClasses.border} border`}>
          <div className="text-center">
            <Plane className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <h3 className={`text-lg font-semibold ${themeClasses.text} mb-2`}>No Flights Found</h3>
            <p className={themeClasses.textSecondary}>
              No flights found for {route?.origin || 'BOM'} → {route?.destination || 'DEL'}
            </p>
            <button
              onClick={handleForceRefresh}
              className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Refresh Data
            </button>
          </div>
        </div>
      )}

      {/* Flights Grid */}
      {!loading && !error && flights.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {flights.map((flight, index) => (
            <FlightCard key={flight.flight_id || index} flight={flight} index={index} />
          ))}
        </div>
      )}

      {/* Live Status Footer */}
      <div className={`text-center text-sm ${themeClasses.textSecondary} mt-6`}>
        <div className="flex items-center justify-center space-x-4">
          <div className="flex items-center space-x-1">
            <div className={`w-2 h-2 rounded-full ${autoRefresh ? 'bg-green-500 animate-pulse' : 'bg-gray-500'}`}></div>
            <span>{autoRefresh ? 'Live Data' : 'Paused'}</span>
          </div>
          <div className="flex items-center space-x-1">
            <Clock className="w-4 h-4" />
            <span>Updates every 60 seconds</span>
          </div>
          <div className="flex items-center space-x-1">
            <MapPin className="w-4 h-4" />
            <span>Route: {route?.origin || 'BOM'} → {route?.destination || 'DEL'}</span>
          </div>
          <div className="flex items-center space-x-1">
            <Plane className="w-4 h-4" />
            <span>With Geospatial Data</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default LiveFlights
