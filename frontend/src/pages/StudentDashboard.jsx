import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import client from '../api/client'

export default function StudentDashboard() {
  const [allCourses, setAllCourses] = useState([])
  const [enrolledIds, setEnrolledIds] = useState(new Set())
  const [loading, setLoading] = useState(true)
  const [enrollingId, setEnrollingId] = useState(null)
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState('all')
  const [msg, setMsg] = useState({ type: '', text: '' })

  const showMsg = (type, text) => {
    setMsg({ type, text })
    setTimeout(() => setMsg({ type: '', text: '' }), 3500)
  }

  const fetchData = async () => {
    try {
      const [allRes, enrolledRes] = await Promise.all([
        client.get('/api/courses/'),
        client.get('/api/courses/enrolled'),
      ])
      setAllCourses(allRes.data)
      setEnrolledIds(new Set(enrolledRes.data.map(c => c.id)))
    } catch {
      showMsg('danger', 'Failed to load courses')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchData() }, [])

  const handleEnroll = async (courseId) => {
    setEnrollingId(courseId)
    try {
      await client.post(`/api/courses/${courseId}/enroll`)
      setEnrolledIds(new Set([...enrolledIds, courseId]))
      showMsg('success', 'Successfully enrolled!')
    } catch (err) {
      showMsg('danger', err.response?.data?.detail || 'Enrollment failed')
    } finally {
      setEnrollingId(null)
    }
  }

  const handleUnenroll = async (courseId) => {
    if (!confirm('Unenroll from this course?')) return
    try {
      await client.delete(`/api/courses/${courseId}/unenroll`)
      const next = new Set(enrolledIds)
      next.delete(courseId)
      setEnrolledIds(next)
      showMsg('success', 'Unenrolled successfully')
    } catch {
      showMsg('danger', 'Failed to unenroll')
    }
  }

  const filtered = allCourses.filter(c => {
    const matchSearch = c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.description?.toLowerCase().includes(search.toLowerCase()) ||
      c.course_code.toLowerCase().includes(search.toLowerCase())
    if (tab === 'enrolled') return matchSearch && enrolledIds.has(c.id)
    return matchSearch
  })

  const hintLabel = (level) => ['', 'Minimal hints', 'Balanced', 'Generous hints'][level] || ''

  return (
    <div className="container py-4">
      {/* Header */}
      <div className="mb-4">
        <h2 className="fw-bold mb-0">
          <i className="bi bi-journal-bookmark-fill me-2 text-warning"></i>Course Catalogue
        </h2>
        <p className="text-muted">Browse and enroll in available courses</p>
      </div>

      {msg.text && (
        <div className={`alert alert-${msg.type} py-2`}>
          {msg.text}
        </div>
      )}

      {/* Controls */}
      <div className="d-flex flex-wrap gap-3 mb-4">
        <ul className="nav nav-pills">
          <li className="nav-item">
            <button className={`nav-link ${tab === 'all' ? 'active' : ''}`} onClick={() => setTab('all')}>
              All Courses
              <span className="badge bg-secondary ms-2">{allCourses.length}</span>
            </button>
          </li>
          <li className="nav-item">
            <button className={`nav-link ${tab === 'enrolled' ? 'active' : ''}`} onClick={() => setTab('enrolled')}>
              Enrolled
              <span className="badge bg-warning text-dark ms-2">{enrolledIds.size}</span>
            </button>
          </li>
        </ul>

        <div className="ms-auto" style={{ minWidth: '240px' }}>
          <div className="input-group">
            <span className="input-group-text bg-white">
              <i className="bi bi-search text-muted"></i>
            </span>
            <input
              type="text"
              className="form-control"
              placeholder="Search courses…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Course cards */}
      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-warning" />
          <p className="mt-2 text-muted">Loading courses…</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-5 text-muted">
          <i className="bi bi-journal-x display-4"></i>
          <p className="mt-2">{tab === 'enrolled' ? 'You are not enrolled in any courses yet.' : 'No courses found.'}</p>
        </div>
      ) : (
        <div className="row g-4">
          {filtered.map(course => {
            const isEnrolled = enrolledIds.has(course.id)
            const isEnrolling = enrollingId === course.id
            return (
              <div key={course.id} className="col-md-6 col-lg-4">
                <div className={`card h-100 shadow-sm border-0 ${isEnrolled ? 'border-start border-warning border-4' : ''}`}>
                  <div className="card-body">
                    <div className="d-flex justify-content-between align-items-start mb-2">
                      <h5 className="card-title fw-bold mb-0">{course.name}</h5>
                      {isEnrolled && (
                        <span className="badge bg-warning text-dark">
                          <i className="bi bi-check-circle me-1"></i>Enrolled
                        </span>
                      )}
                    </div>

                    <p className="text-muted small mb-3" style={{ minHeight: '2.5rem' }}>
                      {course.description || <em>No description</em>}
                    </p>

                    <div className="d-flex flex-wrap gap-2 mb-3">
                      <span className="badge bg-dark">
                        <i className="bi bi-person me-1"></i>
                        {course.instructor?.name || 'Instructor'}
                      </span>
                      <span className="badge bg-secondary">
                        <i className="bi bi-people me-1"></i>
                        {course.enrollment_count ?? 0}
                      </span>
                      <span className="badge bg-light text-dark border">
                        {hintLabel(course.hint_level)}
                      </span>
                    </div>
                  </div>

                  <div className="card-footer bg-transparent border-0 d-flex gap-2 pb-3 px-3">
                    {isEnrolled ? (
                      <>
                        <Link
                          to={`/student/chat/${course.id}`}
                          className="btn btn-dark btn-sm flex-grow-1"
                        >
                          <i className="bi bi-chat-dots me-1"></i>Open Chat
                        </Link>
                        <button
                          className="btn btn-outline-secondary btn-sm"
                          onClick={() => handleUnenroll(course.id)}
                          title="Unenroll"
                        >
                          <i className="bi bi-x-lg"></i>
                        </button>
                      </>
                    ) : (
                      <button
                        className="btn btn-warning btn-sm flex-grow-1 fw-semibold"
                        onClick={() => handleEnroll(course.id)}
                        disabled={isEnrolling}
                      >
                        {isEnrolling
                          ? <span className="spinner-border spinner-border-sm me-1" />
                          : <i className="bi bi-plus-circle me-1"></i>
                        }
                        Enroll
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
