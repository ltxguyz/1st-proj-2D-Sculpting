import { useState, useRef, useEffect, useCallback } from 'react'
import './App.css'

function App() {
  // State management
  const [shapeType, setShapeType] = useState('circle')
  const [brushMode, setBrushMode] = useState('pull')
  const [brushSize, setBrushSize] = useState(40)
  const [brushStrength, setBrushStrength] = useState(1.0)
  const [points, setPoints] = useState([])
  const [basePoints, setBasePoints] = useState([]) // Store original shape for reset
  const [isDragging, setIsDragging] = useState(false)
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 })
  const [shapeColor, setShapeColor] = useState('#4a90e2')
  const [symmetryEnabled, setSymmetryEnabled] = useState(false)
  const [history, setHistory] = useState([]) // Array of point states for undo/redo
  const [historyIndex, setHistoryIndex] = useState(-1) // Current position in history

  // Refs
  const canvasRef = useRef(null)
  const ctxRef = useRef(null)
  const isMouseDownRef = useRef(false)
  const animationFrameRef = useRef(null)
  const pointsBeforeStrokeRef = useRef(null) // Store points before starting a stroke

  // Generate shape points based on type
  const generateShapePoints = (type, canvasWidth, canvasHeight) => {
    const centerX = canvasWidth / 2
    const centerY = canvasHeight / 2
    const baseRadius = Math.min(canvasWidth, canvasHeight) * 0.3
    const newPoints = []

    switch (type) {
      case 'circle': {
        const numPoints = 64
        for (let i = 0; i < numPoints; i++) {
          const angle = (2 * Math.PI * i) / numPoints
          newPoints.push({
            x: centerX + baseRadius * Math.cos(angle),
            y: centerY + baseRadius * Math.sin(angle),
          })
        }
        break
      }
      case 'rectangle': {
        const width = baseRadius * 1.5
        const height = baseRadius * 1.2
        const numPointsPerSide = 20
        
        // Top edge (left to right)
        for (let i = 0; i < numPointsPerSide; i++) {
          const t = i / numPointsPerSide
          newPoints.push({
            x: centerX - width / 2 + width * t,
            y: centerY - height / 2,
          })
        }
        // Right edge (top to bottom)
        for (let i = 0; i < numPointsPerSide; i++) {
          const t = i / numPointsPerSide
          newPoints.push({
            x: centerX + width / 2,
            y: centerY - height / 2 + height * t,
          })
        }
        // Bottom edge (right to left)
        for (let i = 0; i < numPointsPerSide; i++) {
          const t = i / numPointsPerSide
          newPoints.push({
            x: centerX + width / 2 - width * t,
            y: centerY + height / 2,
          })
        }
        // Left edge (bottom to top)
        for (let i = 0; i < numPointsPerSide; i++) {
          const t = i / numPointsPerSide
          newPoints.push({
            x: centerX - width / 2,
            y: centerY + height / 2 - height * t,
          })
        }
        break
      }
      case 'triangle': {
        const numPointsPerSide = 25
        const size = baseRadius * 1.5
        // Top vertex
        const topX = centerX
        const topY = centerY - size
        // Bottom left
        const bottomLeftX = centerX - size * 0.866
        const bottomLeftY = centerY + size * 0.5
        // Bottom right
        const bottomRightX = centerX + size * 0.866
        const bottomRightY = centerY + size * 0.5

        // Top to bottom left
        for (let i = 0; i < numPointsPerSide; i++) {
          const t = i / numPointsPerSide
          newPoints.push({
            x: topX + (bottomLeftX - topX) * t,
            y: topY + (bottomLeftY - topY) * t,
          })
        }
        
        // Bottom left to bottom right
        for (let i = 0; i < numPointsPerSide; i++) {
          const t = i / numPointsPerSide
          newPoints.push({
            x: bottomLeftX + (bottomRightX - bottomLeftX) * t,
            y: bottomLeftY + (bottomRightY - bottomLeftY) * t,
          })
        }
        
        // Bottom right to top
        for (let i = 0; i < numPointsPerSide; i++) {
          const t = i / numPointsPerSide
          newPoints.push({
            x: bottomRightX + (topX - bottomRightX) * t,
            y: bottomRightY + (topY - bottomRightY) * t,
          })
        }
        break
      }
      case 'blob': {
        const numPoints = 64
        // Use sine waves to create smooth, organic curves
        const waves = [
          { amplitude: 0.15, frequency: 3, phase: 0 },
          { amplitude: 0.1, frequency: 5, phase: Math.PI / 4 },
          { amplitude: 0.08, frequency: 7, phase: Math.PI / 2 },
        ]
        for (let i = 0; i < numPoints; i++) {
          const angle = (2 * Math.PI * i) / numPoints
          // Sum multiple sine waves for smooth variation
          let variation = 1
          for (const wave of waves) {
            variation += wave.amplitude * Math.sin(wave.frequency * angle + wave.phase)
          }
          newPoints.push({
            x: centerX + baseRadius * Math.cos(angle) * variation,
            y: centerY + baseRadius * Math.sin(angle) * variation,
          })
        }
        break
      }
      default:
        break
    }

    return newPoints
  }

  // Initialize canvas and shape
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    ctxRef.current = ctx

    // Set canvas size
    const resizeCanvas = () => {
      canvas.width = canvas.offsetWidth
      canvas.height = canvas.offsetHeight
      // Regenerate points for new size
      const newPoints = generateShapePoints(shapeType, canvas.width, canvas.height)
      setPoints(newPoints)
      setBasePoints(newPoints)
    }

    resizeCanvas()
    window.addEventListener('resize', resizeCanvas)

    return () => {
      window.removeEventListener('resize', resizeCanvas)
    }
  }, [])

  // Regenerate shape when shape type changes
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !ctxRef.current) return

    const newPoints = generateShapePoints(shapeType, canvas.width, canvas.height)
    setPoints(newPoints)
    setBasePoints(newPoints)
    // Reset history when shape type changes
    setHistory([JSON.parse(JSON.stringify(newPoints))])
    setHistoryIndex(0)
  }, [shapeType])

  // Save initial state to history when points are first set
  useEffect(() => {
    if (points.length > 0 && history.length === 0) {
      setHistory([JSON.parse(JSON.stringify(points))])
      setHistoryIndex(0)
    }
  }, [])

  // Keyboard event handler for undo/redo
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Check for Cmd+Z (Mac) or Ctrl+Z (Windows/Linux)
      if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault()
        // Undo
        setHistoryIndex((currentIndex) => {
          if (currentIndex > 0) {
            const newIndex = currentIndex - 1
            setHistory((currentHistory) => {
              if (currentHistory[newIndex]) {
                setPoints(JSON.parse(JSON.stringify(currentHistory[newIndex])))
              }
              return currentHistory
            })
            return newIndex
          }
          return currentIndex
        })
      }
      // Check for Cmd+Shift+Z or Ctrl+Y (redo)
      else if ((e.metaKey || e.ctrlKey) && (e.key === 'z' && e.shiftKey || e.key === 'y')) {
        e.preventDefault()
        // Redo
        setHistory((currentHistory) => {
          setHistoryIndex((currentIndex) => {
            if (currentIndex < currentHistory.length - 1) {
              const newIndex = currentIndex + 1
              setPoints(JSON.parse(JSON.stringify(currentHistory[newIndex])))
              return newIndex
            }
            return currentIndex
          })
          return currentHistory
        })
      }
      // Brush size shortcuts: "[" to decrease, "]" to increase
      else if (e.key === '[') {
        e.preventDefault()
        setBrushSize((currentSize) => Math.max(10, currentSize - 5))
      }
      else if (e.key === ']') {
        e.preventDefault()
        setBrushSize((currentSize) => Math.min(100, currentSize + 5))
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  // Draw shape on canvas
  const drawShape = () => {
    const ctx = ctxRef.current
    const canvas = canvasRef.current
    if (!ctx || !canvas || points.length === 0) return

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    // Draw background
    ctx.fillStyle = '#f5f5f5'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // Draw shape using Bezier curves
    ctx.beginPath()
    
    if (points.length < 2) {
      // If not enough points, just draw a point
      ctx.arc(points[0].x, points[0].y, 1, 0, 2 * Math.PI)
      ctx.closePath()
    } else if (points.length === 2) {
      // For just 2 points, use a simple quadratic curve
      const midX = (points[0].x + points[1].x) / 2
      const midY = (points[0].y + points[1].y) / 2
      ctx.moveTo(points[0].x, points[0].y)
      ctx.quadraticCurveTo(midX, midY, points[1].x, points[1].y)
      ctx.closePath()
    } else {
      // For 3+ points, use cubic Bezier curves for smooth transitions
      const numPoints = points.length
      
      // Start at first point
      ctx.moveTo(points[0].x, points[0].y)
      
      // Calculate control points for each segment to create smooth curves
      for (let i = 0; i < numPoints; i++) {
        const current = points[i]
        const next = points[(i + 1) % numPoints]
        const prev = points[(i - 1 + numPoints) % numPoints]
        const nextNext = points[(i + 2) % numPoints]
        
        // Calculate direction vectors for smooth curve
        const dx1 = (next.x - prev.x) * 0.3 // Control point 1 offset
        const dy1 = (next.y - prev.y) * 0.3
        const dx2 = (nextNext.x - current.x) * 0.3 // Control point 2 offset
        const dy2 = (nextNext.y - current.y) * 0.3
        
        // Control points positioned to create smooth curve
        const cp1x = current.x + dx1
        const cp1y = current.y + dy1
        const cp2x = next.x - dx2
        const cp2y = next.y - dy2
        
        // Draw cubic Bezier curve to next point
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, next.x, next.y)
      }
      
      ctx.closePath()
    }
    ctx.fillStyle = shapeColor
    ctx.fill()
    // Stroke removed by default

    // Draw symmetry line if enabled (above the shape)
    if (symmetryEnabled) {
      const centerX = canvas.width / 2
      ctx.beginPath()
      ctx.moveTo(centerX, 0)
      ctx.lineTo(centerX, canvas.height)
      ctx.strokeStyle = '#999'
      ctx.lineWidth = 2
      ctx.setLineDash([10, 5])
      ctx.stroke()
      ctx.setLineDash([])
    }

    // Draw brush cursor
    if (cursorPos.x > 0 && cursorPos.y > 0) {
      ctx.beginPath()
      ctx.arc(cursorPos.x, cursorPos.y, brushSize, 0, 2 * Math.PI)
      ctx.strokeStyle = brushMode === 'pull' ? '#4caf50' : '#f44336'
      ctx.lineWidth = 1
      ctx.setLineDash([3, 3])
      ctx.stroke()
      ctx.setLineDash([])
    }
  }

  // Redraw whenever points or UI parameters change
  useEffect(() => {
    drawShape()
  }, [points, cursorPos, brushSize, brushMode, shapeColor, symmetryEnabled])

  // Get canvas coordinates from mouse event
  const getCanvasCoords = (e) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }

    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height

    const clientX = e.touches ? e.touches[0].clientX : e.clientX
    const clientY = e.touches ? e.touches[0].clientY : e.clientY

    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    }
  }

  // Apply deformation to points
  const applyDeformation = useCallback((brushX, brushY) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const centerX = canvas.width / 2

    setPoints((prevPoints) => {
      if (prevPoints.length === 0) return prevPoints
      // Create a map to track which points have been modified
      const modifiedPoints = new Map()

      // Helper function to calculate deformation for a point
      const calculateDeformation = (point, brushX, brushY) => {
        const dx = point.x - brushX
        const dy = point.y - brushY
        const distance = Math.sqrt(dx * dx + dy * dy)
        
        // Extend influence slightly beyond brush radius for better control
        const effectiveRadius = brushSize * 1.2

        if (distance < effectiveRadius && distance > 0) {
          // Calculate influence based on distance (stronger at center, weaker at edges)
          const normalizedDistance = distance / effectiveRadius
          const influence = (1 - normalizedDistance) * brushStrength
          
          // Calculate the direction vector from brush to point
          const angle = Math.atan2(dy, dx)
          
          // Movement amount scales with brush size and influence
          // Different multipliers for pull (1.5) and push (1.0)
          const multiplier = brushMode === 'pull' ? 1.5 : 1.0
          const moveAmount = influence * brushSize * multiplier

          let deltaX, deltaY
          if (brushMode === 'pull') {
            // Move point outward from brush center (away from brush)
            deltaX = Math.cos(angle) * moveAmount
            deltaY = Math.sin(angle) * moveAmount
          } else {
            // Push mode: move point inward (toward brush center)
            deltaX = -Math.cos(angle) * moveAmount
            deltaY = -Math.sin(angle) * moveAmount
          }

          return { deltaX, deltaY }
        }
        return null
      }

      // Process each point
      prevPoints.forEach((point, index) => {
        if (modifiedPoints.has(index)) return

        // Calculate deformation from the brush
        const deformation = calculateDeformation(point, brushX, brushY)
        
        if (deformation) {
          // Apply deformation to this point
          const newPoint = {
            x: point.x + deformation.deltaX,
            y: point.y + deformation.deltaY,
          }
          modifiedPoints.set(index, newPoint)

          // If symmetry is enabled, find and deform the mirror point
          if (symmetryEnabled) {
            // Calculate where this point's mirror should be
            const mirroredPointX = 2 * centerX - point.x
            const mirroredPointY = point.y

            // Find the point closest to the mirrored position
            let closestMirrorIndex = -1
            let closestMirrorDistance = Infinity

            prevPoints.forEach((p, i) => {
              if (modifiedPoints.has(i) || i === index) return

              const dx = p.x - mirroredPointX
              const dy = p.y - mirroredPointY
              const dist = Math.sqrt(dx * dx + dy * dy)

              if (dist < closestMirrorDistance) {
                closestMirrorDistance = dist
                closestMirrorIndex = i
              }
            })

            // Apply mirrored deformation to the mirror point
            if (closestMirrorIndex !== -1 && closestMirrorDistance < Math.max(canvas.width * 0.2, 80)) {
              const mirrorPoint = prevPoints[closestMirrorIndex]
              
              // Mirror the deformation vector (flip X, keep Y)
              const mirroredDeltaX = -deformation.deltaX
              const mirroredDeltaY = deformation.deltaY

              modifiedPoints.set(closestMirrorIndex, {
                x: mirrorPoint.x + mirroredDeltaX,
                y: mirrorPoint.y + mirroredDeltaY,
              })
            }
          }
        }
      })

      // Return the modified points array
      return prevPoints.map((point, index) => {
        return modifiedPoints.get(index) || point
      })
    })
  }, [brushSize, brushStrength, brushMode, symmetryEnabled])

  // Mouse event handlers
  const handleMouseDown = (e) => {
    isMouseDownRef.current = true
    setIsDragging(true)
    const coords = getCanvasCoords(e)
    setCursorPos(coords)
    // Save current state before starting a new stroke
    pointsBeforeStrokeRef.current = JSON.parse(JSON.stringify(points))
    applyDeformation(coords.x, coords.y)
  }

  const handleMouseMove = (e) => {
    const coords = getCanvasCoords(e)
    setCursorPos(coords)

    if (isMouseDownRef.current) {
      // Cancel previous animation frame
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }

      // Use requestAnimationFrame for smooth updates
      animationFrameRef.current = requestAnimationFrame(() => {
        applyDeformation(coords.x, coords.y)
      })
    }
  }

  const handleMouseUp = () => {
    isMouseDownRef.current = false
    setIsDragging(false)
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current)
    }
    
    // Save to history after stroke is complete
    if (pointsBeforeStrokeRef.current) {
      setPoints((currentPoints) => {
        // Only save if points actually changed
        const pointsChanged = JSON.stringify(currentPoints) !== JSON.stringify(pointsBeforeStrokeRef.current)
        if (pointsChanged) {
          // Remove any history after current index (when undoing and then making new changes)
          const newHistory = history.slice(0, historyIndex + 1)
          // Add the state before the stroke
          newHistory.push(JSON.parse(JSON.stringify(pointsBeforeStrokeRef.current)))
          // Add the state after the stroke
          newHistory.push(JSON.parse(JSON.stringify(currentPoints)))
          setHistory(newHistory)
          setHistoryIndex(newHistory.length - 1)
        }
        pointsBeforeStrokeRef.current = null
        return currentPoints
      })
    }
  }

  const handleMouseLeave = () => {
    isMouseDownRef.current = false
    setIsDragging(false)
    setCursorPos({ x: 0, y: 0 })
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current)
    }
  }

  // Touch event handlers
  const handleTouchStart = (e) => {
    e.preventDefault()
    handleMouseDown(e)
  }

  const handleTouchMove = (e) => {
    e.preventDefault()
    handleMouseMove(e)
  }

  const handleTouchEnd = (e) => {
    e.preventDefault()
    handleMouseUp()
  }


  // Reset shape to base
  const handleReset = () => {
    setPoints([...basePoints])
    // Reset history
    setHistory([JSON.parse(JSON.stringify(basePoints))])
    setHistoryIndex(0)
  }

  // Clear and start new shape
  const handleClear = () => {
    setShapeType('circle')
    const canvas = canvasRef.current
    if (canvas) {
      const newPoints = generateShapePoints('circle', canvas.width, canvas.height)
      setPoints(newPoints)
      setBasePoints(newPoints)
      // Reset history
      setHistory([JSON.parse(JSON.stringify(newPoints))])
      setHistoryIndex(0)
    }
  }

  // Helper function to evaluate a Bezier curve at parameter t (0 to 1)
  const evaluateBezier = (p0, cp1, cp2, p1, t) => {
    const u = 1 - t
    const tt = t * t
    const uu = u * u
    const uuu = uu * u
    const ttt = tt * t
    
    const x = uuu * p0.x + 3 * uu * t * cp1.x + 3 * u * tt * cp2.x + ttt * p1.x
    const y = uuu * p0.y + 3 * uu * t * cp1.y + 3 * u * tt * cp2.y + ttt * p1.y
    
    return { x, y }
  }

  // Add more points to the shape without changing its shape
  const handleAddPoints = () => {
    if (points.length < 2) return

    // Save current state to history before adding points
    const currentState = JSON.parse(JSON.stringify(points))
    const newHistory = history.slice(0, historyIndex + 1)
    newHistory.push(currentState)
    setHistory(newHistory)
    setHistoryIndex(newHistory.length - 1)

    setPoints((prevPoints) => {
      if (prevPoints.length < 2) return prevPoints

      const newPoints = []
      const numPoints = prevPoints.length

      for (let i = 0; i < numPoints; i++) {
        const current = prevPoints[i]
        const next = prevPoints[(i + 1) % numPoints]
        const prev = prevPoints[(i - 1 + numPoints) % numPoints]
        const nextNext = prevPoints[(i + 2) % numPoints]

        // Add the current point
        newPoints.push({ x: current.x, y: current.y })

        // Calculate control points (same as in drawShape)
        const dx1 = (next.x - prev.x) * 0.3
        const dy1 = (next.y - prev.y) * 0.3
        const dx2 = (nextNext.x - current.x) * 0.3
        const dy2 = (nextNext.y - current.y) * 0.3

        const cp1 = { x: current.x + dx1, y: current.y + dy1 }
        const cp2 = { x: next.x - dx2, y: next.y - dy2 }

        // Add a point at the midpoint (t = 0.5) of the Bezier curve
        const midPoint = evaluateBezier(current, cp1, cp2, next, 0.5)
        newPoints.push(midPoint)
      }

      return newPoints
    })
  }

  // Simplify shape by removing points (reduce by ~50%)
  const handleSimplify = () => {
    if (points.length <= 4) return // Don't simplify if too few points

    // Save current state to history before simplifying
    const currentState = JSON.parse(JSON.stringify(points))
    const newHistory = history.slice(0, historyIndex + 1)
    newHistory.push(currentState)
    setHistory(newHistory)
    setHistoryIndex(newHistory.length - 1)

    setPoints((prevPoints) => {
      // Remove every other point to reduce by ~50%
      const newPoints = []
      for (let i = 0; i < prevPoints.length; i += 2) {
        newPoints.push(prevPoints[i])
      }
      
      // Ensure we have at least 3 points for a valid shape
      if (newPoints.length < 3 && prevPoints.length >= 3) {
        // If we removed too many, keep every point but skip one in the middle
        return prevPoints.filter((_, i) => i % 2 === 0 || i === Math.floor(prevPoints.length / 2))
      }
      
      return newPoints.length >= 3 ? newPoints : prevPoints
    })
  }

  return (
    <div className="app">
      <div className="toolbar">
        <h2 className="toolbar-title">2D Sculpting</h2>

        <div className="toolbar-section">
          <h3>Shape</h3>
          <div className="button-group">
            <button
              className={shapeType === 'circle' ? 'active' : ''}
              onClick={() => setShapeType('circle')}
            >
              Circle
            </button>
            <button
              className={shapeType === 'rectangle' ? 'active' : ''}
              onClick={() => setShapeType('rectangle')}
            >
              Rectangle
            </button>
            <button
              className={shapeType === 'triangle' ? 'active' : ''}
              onClick={() => setShapeType('triangle')}
            >
              Triangle
            </button>
            <button
              className={shapeType === 'blob' ? 'active' : ''}
              onClick={() => setShapeType('blob')}
            >
              Blob
            </button>
          </div>
        </div>

        <div className="toolbar-section">
          <h3>Brush Mode</h3>
          <div className="button-group">
            <button
              className={brushMode === 'pull' ? 'active' : ''}
              onClick={() => setBrushMode('pull')}
            >
              Pull
            </button>
            <button
              className={brushMode === 'push' ? 'active' : ''}
              onClick={() => setBrushMode('push')}
            >
              Push
            </button>
          </div>
        </div>

        <div className="toolbar-section">
          <label>
            <h3>Brush Size: {brushSize}px</h3>
            <input
              type="range"
              min="10"
              max="100"
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="toolbar-section">
          <label>
            <h3>Brush Strength: {brushStrength.toFixed(1)}</h3>
            <input
              type="range"
              min="0.1"
              max="2.0"
              step="0.1"
              value={brushStrength}
              onChange={(e) => setBrushStrength(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="toolbar-section">
          <h3>Shape Color</h3>
          <input
            type="color"
            value={shapeColor}
            onChange={(e) => setShapeColor(e.target.value)}
            className="color-picker-full"
          />
        </div>

        <div className="toolbar-section">
          <h3>Symmetry</h3>
          <button
            className={symmetryEnabled ? 'active' : ''}
            onClick={() => setSymmetryEnabled(!symmetryEnabled)}
            style={{ width: '100%' }}
          >
            {symmetryEnabled ? 'Symmetry: On' : 'Symmetry: Off'}
          </button>
        </div>

        <div className="toolbar-actions">
          <button onClick={handleAddPoints} className="action-button">
            Add Points
          </button>
          <button onClick={handleSimplify} className="action-button">
            Simplify
          </button>
          <button onClick={handleReset} className="action-button">
            Reset Shape
          </button>
          <button onClick={handleClear} className="action-button">
            New Shape
          </button>
        </div>
      </div>

      <div className="canvas-container">
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="canvas"
        />
      </div>
    </div>
  )
}

export default App

