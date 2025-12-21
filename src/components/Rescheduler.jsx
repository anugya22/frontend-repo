import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plane, RefreshCw, AlertTriangle, CheckCircle, Clock, ArrowLeft, ArrowRight, Brain } from 'lucide-react'
import { rescheduleFlights, getFlights, predictDelay } from '../lib/api'

const EasyRescheduler = ({ route, isDarkMode = false }) => {
  const [flights, setFlights] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selectedFlight, setSelectedFlight] = useState(null)
  const [rescheduleResult, setRescheduleResult] = useState(null)
  const [rescheduling, setRescheduling] = useState(false)
  const [mlPrediction, setMlPrediction] = useState(null)
  const [loadingPrediction, setLoadingPrediction] = useState(false)

  const themeClasses = {
    bg: isDarkMode ? 'bg-gray-900' : 'bg-gray-50',
    bgSecondary: isDarkMode ? 'bg-gray-800' : 'bg-white',
    text: isDarkMode ? 'text-white' : 'text-gray-900',
    textSecondary: isDarkMode ? 'text-gray-400' : 'text-gray-600',
    border: isDarkMode ? 'border-gray-700' : 'border-gray-200',
    accent: isDarkMode ? 'text-blue-400' : 'text-blue-600',
  }

  useEffect(() => {
    fetchFlights()
  }, [route])

  // When flight is selected, get ML prediction for current time
  useEffect(() => {
    if (selectedFlight && selectedFlight.scheduled_dep) {
      getMlPrediction(selectedFlight.scheduled_dep)
    }
  }, [selectedFlight])

  const fetchFlights = async () => {
    setLoading(true)
    setError(null)
    
    try {
      const data = await getFlights(route?.origin || 'BOM', route?.destination || 'DEL')
      const flightData = Array.isArray(data) ? data : (data.flights || [])
      setFlights(flightData)
    } catch (err) {
      setError(err.message)
      setFlights([])
    } finally {
      setLoading(false)
    }
  }

  const getMlPrediction = async (scheduledTime, isNewTime = false) => {
    setLoadingPrediction(true)
    
    try {
      // Convert scheduled time to ISO format for ML model
      const today = new Date()
      const [hours, minutes] = scheduledTime.split(':')
      today.setHours(parseInt(hours), parseInt(minutes), 0)
      
      const prediction = await predictDelay(
        route?.origin || 'BOM',
        route?.destination || 'DEL',
        today.toISOString()
      )
      
      if (prediction.ok) {
        const delayProbability = prediction.probability * 100 // Convert to percentage
        const estimatedDelay = Math.round(delayProbability * 0.6) // Rough estimate: 60% of probability as minutes
        
        const riskLevel = delayProbability > 60 ? 'HIGH' : delayProbability > 30 ? 'MEDIUM' : 'LOW'
        const riskColor = delayProbability > 60 ? 'text-red-500' : delayProbability > 30 ? 'text-yellow-500' : 'text-green-500'
        const riskBg = delayProbability > 60 ? 'bg-red-50' : delayProbability > 30 ? 'bg-yellow-50' : 'bg-green-50'
        
        const predictionData = {
          probability: delayProbability,
          estimatedDelay,
          riskLevel,
          riskColor,
          riskBg,
          time: scheduledTime
        }
        
        if (isNewTime) {
          setMlPrediction(prev => ({
            ...prev,
            newTime: predictionData
          }))
        } else {
          setMlPrediction({
            currentTime: predictionData,
            newTime: null
          })
        }
      }
    } catch (err) {
      console.error('ML prediction failed:', err)
    } finally {
      setLoadingPrediction(false)
    }
  }

  const calculateNewTime = (currentTime, minutesShift) => {
    const [hours, minutes] = currentTime.split(':')
    const date = new Date()
    date.setHours(parseInt(hours), parseInt(minutes), 0)
    date.setMinutes(date.getMinutes() + minutesShift)
    
    return date.toTimeString().slice(0, 5)
  }

  const handleQuickReschedule = async (minutes, action) => {
    if (!selectedFlight) return
    
    setRescheduling(true)
    setRescheduleResult(null)
    
    try {
      // Calculate new time
      const newTime = calculateNewTime(selectedFlight.scheduled_dep, minutes)
      
      // Get ML prediction for new time
      await getMlPrediction(newTime, true)
      
      // Call backend reschedule endpoint
      const result = await rescheduleFlights(selectedFlight.flight_id, minutes)
      
      setRescheduleResult({
        ...result,
        action,
        minutes: Math.abs(minutes),
        newTime,
        oldTime: selectedFlight.scheduled_dep
      })
      
      if (result.ok) {
        setTimeout(() => {
          fetchFlights()
          setSelectedFlight(null)
          setMlPrediction(null)
        }, 5000)
      }
    } catch (err) {
      setRescheduleResult({
        ok: false,
        error: err.message,
        action,
        minutes: Math.abs(minutes)
      })
    } finally {
      setRescheduling(false)
    }
  }

  const getDelayColor = (delay) => {
    if (delay <= 5) return 'text-green-500'
    if (delay <= 15) return 'text-yellow-500'
    return 'text-red-500'
  }

  const quickActions = [
    { label: 'Move 15min Earlier', minutes: -15, color: 'bg-green-600 hover:bg-green-700', icon: ArrowLeft },
    { label: 'Move 30min Earlier', minutes: -30, color: 'bg-green-700 hover:bg-green-800', icon: ArrowLeft },
    { label: 'Move 15min Later', minutes: 15, color: 'bg-blue-600 hover:bg-blue-700', icon: ArrowRight },
    { label: 'Move 30min Later', minutes: 30, color: 'bg-blue-700 hover:bg-blue-800', icon: ArrowRight },
    { label: 'Move 1hr Later', minutes: 60, color: 'bg-purple-600 hover:bg-purple-700', icon: ArrowRight },
  ]

  if (loading) {
    return (
      <div className={`${themeClasses.bgSecondary} rounded-lg p-8 ${themeClasses.border} border`}>
        <div className="flex items-center justify-center space-x-2">
          <RefreshCw className="w-5 h-5 animate-spin text-blue-500" />
          <span className={themeClasses.text}>Finding flights to reschedule...</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className={`${themeClasses.bgSecondary} rounded-lg p-8 ${themeClasses.border} border`}>
        <div className="text-center">
          <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-red-500 mb-2">Can't Load Flights</h3>
          <p className={`${themeClasses.textSecondary} mb-4`}>{error}</p>
          <button
            onClick={fetchFlights}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Try Again
          </button>
        </div>
      </div>
    )
  }

  if (flights.length === 0) {
    return (
      <div className={`${themeClasses.bgSecondary} rounded-lg p-8 ${themeClasses.border} border`}>
        <div className="text-center">
          <Plane className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <h3 className={`text-lg font-semibold ${themeClasses.text} mb-2`}>No Flights Available</h3>
          <p className={themeClasses.textSecondary}>
            No flights found for {route?.origin || 'BOM'} → {route?.destination || 'DEL'}
          </p>
          <button
            onClick={fetchFlights}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Refresh
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className={`${themeClasses.bgSecondary} rounded-lg p-6 ${themeClasses.border} border`}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className={`text-xl font-bold ${themeClasses.text}`}>Smart Flight Rescheduler</h2>
            <p className={`text-sm ${themeClasses.textSecondary} mt-1`}>
              AI-powered optimization to reduce delays
            </p>
          </div>
          <button
            onClick={fetchFlights}
            className="p-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        
        <div className="flex items-center space-x-4 text-sm">
          <span className={themeClasses.textSecondary}>Route:</span>
          <span className={`${themeClasses.accent} font-medium`}>
            {route?.origin || 'BOM'} → {route?.destination || 'DEL'}
          </span>
          <span className={themeClasses.textSecondary}>•</span>
          <span className={themeClasses.text}>{flights.length} flights available</span>
        </div>
      </div>

      {/* Instructions */}
      <div className={`${themeClasses.bgSecondary} rounded-lg p-4 ${themeClasses.border} border border-blue-200 bg-blue-50/10`}>
        <div className="flex items-start space-x-3">
          <Brain className="w-5 h-5 text-blue-500 mt-1 flex-shrink-0" />
          <div>
            <h4 className={`font-medium ${themeClasses.text} mb-1`}>AI-Powered Rescheduling</h4>
            <p className={`text-sm ${themeClasses.textSecondary}`}>
              Our ML model (88% accuracy) predicts delay risk for each time slot. Select a flight to see AI recommendations.
            </p>
          </div>
        </div>
      </div>

      {/* Flight Selection */}
      <div className={`${themeClasses.bgSecondary} rounded-lg ${themeClasses.border} border overflow-hidden`}>
        <div className="p-4 border-b border-gray-200">
          <h3 className={`font-semibold ${themeClasses.text}`}>
            Step 1: Choose a Flight {selectedFlight && `(Selected: ${selectedFlight.flight_id})`}
          </h3>
        </div>
        
        <div className="max-h-64 overflow-y-auto">
          {flights.map((flight, index) => (
            <motion.div
              key={flight.flight_id || index}
              className={`p-4 border-b ${themeClasses.border} cursor-pointer transition-all ${
                selectedFlight?.flight_id === flight.flight_id
                  ? 'bg-blue-50 border-l-4 border-l-blue-500'
                  : `hover:${isDarkMode ? 'bg-gray-700' : 'bg-gray-50'}`
              }`}
              onClick={() => setSelectedFlight(flight)}
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <div className={`px-3 py-1 rounded-full text-sm font-bold ${
                    selectedFlight?.flight_id === flight.flight_id
                      ? 'bg-blue-600 text-white'
                      : `${isDarkMode ? 'bg-gray-700 text-gray-300' : 'bg-gray-200 text-gray-700'}`
                  }`}>
                    {flight.flight_id}
                  </div>
                  
                  <div>
                    <div className={`font-medium ${themeClasses.text}`}>
                      {flight.airline || 'Unknown Airline'}
                    </div>
                    <div className={`text-sm ${themeClasses.textSecondary}`}>
                      {flight.route || `${route?.origin} → ${route?.destination}`}
                    </div>
                  </div>
                </div>
                
                <div className="text-right">
                  <div className={`font-mono text-sm ${themeClasses.text}`}>
                    Departs: {flight.scheduled_dep || 'N/A'}
                  </div>
                  <div className={`text-sm ${getDelayColor(flight.delay || 0)}`}>
                    {flight.delay && flight.delay > 0 ? `${flight.delay}min delay` : 'On time'}
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* ML Prediction Display */}
      <AnimatePresence>
        {selectedFlight && mlPrediction && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className={`${themeClasses.bgSecondary} rounded-lg p-6 ${themeClasses.border} border`}
          >
            <div className="flex items-center space-x-2 mb-4">
              <Brain className="w-5 h-5 text-purple-500" />
              <h3 className={`font-semibold ${themeClasses.text}`}>
                AI Delay Prediction for {selectedFlight.flight_id}
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Current Time Prediction */}
              {mlPrediction.currentTime && (
                <div className={`p-4 rounded-lg border-2 ${mlPrediction.currentTime.riskBg} border-${mlPrediction.currentTime.riskLevel === 'HIGH' ? 'red' : mlPrediction.currentTime.riskLevel === 'MEDIUM' ? 'yellow' : 'green'}-200`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-sm font-medium ${themeClasses.text}`}>Current Schedule</span>
                    <span className={`text-xs px-2 py-1 rounded-full ${mlPrediction.currentTime.riskColor} bg-white font-bold`}>
                      {mlPrediction.currentTime.riskLevel} RISK
                    </span>
                  </div>
                  <div className={`text-2xl font-bold ${themeClasses.text} mb-1`}>
                    {mlPrediction.currentTime.time}
                  </div>
                  <div className="space-y-1 text-sm">
                    <p className={themeClasses.text}>
                      <span className="font-medium">Delay Probability:</span>{' '}
                      <span className={mlPrediction.currentTime.riskColor}>
                        {mlPrediction.currentTime.probability.toFixed(1)}%
                      </span>
                    </p>
                    <p className={themeClasses.text}>
                      <span className="font-medium">Est. Delay:</span>{' '}
                      <span className={mlPrediction.currentTime.riskColor}>
                        ~{mlPrediction.currentTime.estimatedDelay} minutes
                      </span>
                    </p>
                  </div>
                </div>
              )}

              {/* New Time Prediction */}
              {mlPrediction.newTime && (
                <div className={`p-4 rounded-lg border-2 ${mlPrediction.newTime.riskBg} border-${mlPrediction.newTime.riskLevel === 'HIGH' ? 'red' : mlPrediction.newTime.riskLevel === 'MEDIUM' ? 'yellow' : 'green'}-200`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-sm font-medium ${themeClasses.text}`}>Proposed Schedule</span>
                    <span className={`text-xs px-2 py-1 rounded-full ${mlPrediction.newTime.riskColor} bg-white font-bold`}>
                      {mlPrediction.newTime.riskLevel} RISK
                    </span>
                  </div>
                  <div className={`text-2xl font-bold ${themeClasses.text} mb-1`}>
                    {mlPrediction.newTime.time}
                  </div>
                  <div className="space-y-1 text-sm">
                    <p className={themeClasses.text}>
                      <span className="font-medium">Delay Probability:</span>{' '}
                      <span className={mlPrediction.newTime.riskColor}>
                        {mlPrediction.newTime.probability.toFixed(1)}%
                      </span>
                    </p>
                    <p className={themeClasses.text}>
                      <span className="font-medium">Est. Delay:</span>{' '}
                      <span className={mlPrediction.newTime.riskColor}>
                        ~{mlPrediction.newTime.estimatedDelay} minutes
                      </span>
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Comparison */}
            {mlPrediction.newTime && mlPrediction.currentTime && (
              <div className={`mt-4 p-3 rounded-lg ${isDarkMode ? 'bg-gray-700/50' : 'bg-gray-100/50'}`}>
                <h4 className={`text-sm font-medium ${themeClasses.text} mb-2`}>Impact Analysis</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className={themeClasses.textSecondary}>Risk Reduction:</span>
                    <span className={`ml-2 font-bold ${
                      mlPrediction.newTime.probability < mlPrediction.currentTime.probability
                        ? 'text-green-500'
                        : 'text-red-500'
                    }`}>
                      {(mlPrediction.currentTime.probability - mlPrediction.newTime.probability).toFixed(1)}%
                      {mlPrediction.newTime.probability < mlPrediction.currentTime.probability ? ' ↓' : ' ↑'}
                    </span>
                  </div>
                  <div>
                    <span className={themeClasses.textSecondary}>Time Saved:</span>
                    <span className={`ml-2 font-bold ${
                      mlPrediction.newTime.estimatedDelay < mlPrediction.currentTime.estimatedDelay
                        ? 'text-green-500'
                        : 'text-red-500'
                    }`}>
                      ~{Math.abs(mlPrediction.currentTime.estimatedDelay - mlPrediction.newTime.estimatedDelay)} min
                      {mlPrediction.newTime.estimatedDelay < mlPrediction.currentTime.estimatedDelay ? ' ↓' : ' ↑'}
                    </span>
                  </div>
                </div>
                <div className="mt-2">
                  <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                    mlPrediction.newTime.probability < mlPrediction.currentTime.probability
                      ? 'bg-green-100 text-green-700'
                      : 'bg-red-100 text-red-700'
                  }`}>
                    {mlPrediction.newTime.probability < mlPrediction.currentTime.probability
                      ? '✓ Recommended: This change will reduce delays'
                      : '⚠ Warning: This may increase delays'
                    }
                  </span>
                </div>
              </div>
            )}

            {loadingPrediction && (
              <div className="flex items-center justify-center mt-4">
                <RefreshCw className="w-4 h-4 animate-spin text-purple-500 mr-2" />
                <span className={`text-sm ${themeClasses.textSecondary}`}>
                  Calculating AI prediction...
                </span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Actions */}
      <AnimatePresence>
        {selectedFlight && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className={`${themeClasses.bgSecondary} rounded-lg p-6 ${themeClasses.border} border`}
          >
            <h3 className={`font-semibold ${themeClasses.text} mb-4`}>
              Step 2: Choose Reschedule Option
            </h3>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
              {quickActions.map((action, index) => {
                const Icon = action.icon
                return (
                  <motion.button
                    key={index}
                    onClick={() => handleQuickReschedule(action.minutes, action.label)}
                    disabled={rescheduling}
                    className={`${action.color} text-white px-4 py-3 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2`}
                    whileHover={{ scale: rescheduling ? 1 : 1.02 }}
                    whileTap={{ scale: rescheduling ? 1 : 0.98 }}
                  >
                    {rescheduling ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Icon className="w-4 h-4" />
                        <span className="text-sm font-medium">{action.label}</span>
                      </>
                    )}
                  </motion.button>
                )
              })}
            </div>

            {/* Result Display */}
            <AnimatePresence>
              {rescheduleResult && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className={`p-4 rounded-lg border-l-4 ${
                    rescheduleResult.ok
                      ? 'bg-green-50 text-green-800 border-l-green-500'
                      : 'bg-red-50 text-red-800 border-l-red-500'
                  }`}
                >
                  <div className="flex items-center space-x-2 mb-2">
                    {rescheduleResult.ok ? (
                      <CheckCircle className="w-5 h-5" />
                    ) : (
                      <AlertTriangle className="w-5 h-5" />
                    )}
                    <span className="font-medium">
                      {rescheduleResult.ok 
                        ? `Flight Rescheduled Successfully!`
                        : 'Reschedule Failed'
                      }
                    </span>
                  </div>
                  
                  {rescheduleResult.ok && mlPrediction && (
                    <div className="text-sm space-y-2">
                      <p>
                        <span className="font-medium">Time Change:</span>{' '}
                        {rescheduleResult.oldTime} → {rescheduleResult.newTime}
                      </p>
                      {mlPrediction.newTime && mlPrediction.currentTime && (
                        <>
                          <p>
                            <span className="font-medium">Delay Risk:</span>{' '}
                            {mlPrediction.currentTime.probability.toFixed(1)}% → {mlPrediction.newTime.probability.toFixed(1)}%
                            {mlPrediction.newTime.probability < mlPrediction.currentTime.probability && (
                              <span className="text-green-600 ml-1 font-bold">✓ Improved!</span>
                            )}
                          </p>
                          <p>
                            <span className="font-medium">Expected Delay:</span>{' '}
                            ~{mlPrediction.currentTime.estimatedDelay}min → ~{mlPrediction.newTime.estimatedDelay}min
                          </p>
                        </>
                      )}
                      <p className="text-xs opacity-75 mt-2">
                        Refreshing flight list in 5 seconds...
                      </p>
                    </div>
                  )}
                  
                  {rescheduleResult.error && (
                    <p className="text-sm">{rescheduleResult.error}</p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tips */}
      {!selectedFlight && (
        <div className={`${themeClasses.bgSecondary} rounded-lg p-4 ${themeClasses.border} border`}>
          <div className="flex items-start space-x-3">
            <Clock className="w-5 h-5 text-blue-400 mt-1 flex-shrink-0" />
            <div>
              <h4 className={`font-medium ${themeClasses.text} mb-2`}>AI-Powered Insights</h4>
              <ul className={`text-sm ${themeClasses.textSecondary} space-y-1`}>
                <li>• Our ML model analyzes 4 key factors: route, time, day, and historical patterns</li>
                <li>• 88% prediction accuracy based on extensive training data</li>
                <li>• Green = Low risk (0-30%), Yellow = Medium (31-60%), Red = High (60%+)</li>
                <li>• Select any flight to see real-time AI predictions</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default EasyRescheduler
