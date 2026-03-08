import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import client from '../api/client'

const STATUS_MAP = {
  pending:    { cls: 'bg-secondary', icon: 'bi-clock',          label: 'Pending' },
  processing: { cls: 'bg-warning text-dark', icon: 'bi-arrow-repeat', label: 'Processing' },
  completed:  { cls: 'bg-success',   icon: 'bi-check-circle',   label: 'Ready' },
  failed:     { cls: 'bg-danger',    icon: 'bi-x-circle',       label: 'Failed' },
}

const FILE_ICONS = {
  pdf: 'bi-file-earmark-pdf text-danger',
  docx: 'bi-file-earmark-word text-primary',
  doc: 'bi-file-earmark-word text-primary',
  pptx: 'bi-file-earmark-slides text-warning',
  ppt: 'bi-file-earmark-slides text-warning',
  txt: 'bi-file-earmark-text text-secondary',
  png: 'bi-file-earmark-image text-success',
  jpg: 'bi-file-earmark-image text-success',
  jpeg: 'bi-file-earmark-image text-success',
  mp4: 'bi-file-earmark-play text-info',
  default: 'bi-file-earmark text-muted',
}

function fileIcon(type) {
  return FILE_ICONS[type] || FILE_ICONS.default
}

export default function CourseManagement() {
  const { courseId } = useParams()
  const fileRef = useRef()

  const [course, setCourse] = useState(null)
  const [materials, setMaterials] = useState([])
  const [students, setStudents] = useState([])
  const [activeTab, setActiveTab] = useState('materials')
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(null)
  const [editMode, setEditMode] = useState(false)
  const [editForm, setEditForm] = useState({})
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const pollRef = useRef(null)

  // ── Data fetching ───────────────────────────────────────────────────────────
  const fetchCourse = async () => {
    const { data } = await client.get(`/api/courses/${courseId}`)
    setCourse(data)
    setEditForm({ name: data.name, description: data.description || '', hint_level: data.hint_level })
  }

  const fetchMaterials = async () => {
    const { data } = await client.get(`/api/courses/${courseId}/materials`)
    setMaterials(data)
  }

  const fetchStudents = async () => {
    const { data } = await client.get(`/api/courses/enrolled-students/${courseId}`)
    setStudents(data)
  }

  useEffect(() => {
    fetchCourse()
    fetchMaterials()
    fetchStudents()
    // Poll material status every 3s while any is processing
    pollRef.current = setInterval(() => {
      fetchMaterials()
    }, 3000)
    return () => clearInterval(pollRef.current)
  }, [courseId])

  // Stop polling when nothing is pending/processing
  useEffect(() => {
    const busy = materials.some(m => ['pending', 'processing'].includes(m.status))
    if (!busy && pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [materials])

  // ── Upload ──────────────────────────────────────────────────────────────────
  const handleUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setUploading(true)
    setUploadProgress(0)
    setError('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      await client.post(`/api/courses/${courseId}/materials`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (ev) => {
          setUploadProgress(Math.round((ev.loaded / ev.total) * 100))
        },
      })
      setSuccessMsg(`"${file.name}" uploaded — ingestion started`)
      setTimeout(() => setSuccessMsg(''), 4000)
      fetchMaterials()
      // Resume polling
      if (!pollRef.current) {
        pollRef.current = setInterval(fetchMaterials, 3000)
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Upload failed')
    } finally {
      setUploading(false)
      setUploadProgress(null)
      fileRef.current.value = ''
    }
  }

  // ── Delete material ─────────────────────────────────────────────────────────
  const handleDeleteMaterial = async (materialId) => {
    if (!confirm('Delete this material and its indexed content?')) return
    try {
      await client.delete(`/api/courses/${courseId}/materials/${materialId}`)
      setMaterials(materials.filter(m => m.id !== materialId))
    } catch {
      alert('Failed to delete material')
    }
  }

  // ── Save course settings ────────────────────────────────────────────────────
  const handleSaveSettings = async (e) => {
    e.preventDefault()
    try {
      const { data } = await client.put(`/api/courses/${courseId}`, editForm)
      setCourse(data)
      setEditMode(false)
      setSuccessMsg('Course settings saved')
      setTimeout(() => setSuccessMsg(''), 3000)
    } catch {
      setError('Failed to save settings')
    }
  }

  if (!course) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '50vh' }}>
        <div className="spinner-border text-warning" />
      </div>
    )
  }

  return (
    <div className="container py-4">
      {/* Breadcrumb */}
      <nav aria-label="breadcrumb" className="mb-3">
        <ol className="breadcrumb">
          <li className="breadcrumb-item">
            <Link to="/instructor/dashboard" className="text-decoration-none">Dashboard</Link>
          </li>
          <li className="breadcrumb-item active">{course.name}</li>
        </ol>
      </nav>

      {/* Course header */}
      <div className="d-flex justify-content-between align-items-start mb-4 flex-wrap gap-2">
        <div>
          <h2 className="fw-bold mb-1">{course.name}</h2>
          <div className="d-flex gap-2 flex-wrap">
            <span className="badge bg-dark"><i className="bi bi-key me-1"></i>{course.course_code}</span>
            <span className={`badge ${course.is_active ? 'bg-success' : 'bg-secondary'}`}>
              {course.is_active ? 'Active' : 'Inactive'}
            </span>
            <span className="badge bg-secondary">
              <i className="bi bi-people me-1"></i>{course.enrollment_count ?? 0} students
            </span>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger alert-dismissible">
        {error}<button className="btn-close" onClick={() => setError('')} />
      </div>}
      {successMsg && <div className="alert alert-success">{successMsg}</div>}

      {/* Tabs */}
      <ul className="nav nav-tabs mb-4">
        {[
          ['materials', 'bi-files', 'Materials'],
          ['students', 'bi-people', 'Students'],
          ['settings', 'bi-gear', 'Settings'],
        ].map(([key, icon, label]) => (
          <li key={key} className="nav-item">
            <button
              className={`nav-link ${activeTab === key ? 'active fw-semibold' : ''}`}
              onClick={() => setActiveTab(key)}
            >
              <i className={`bi ${icon} me-1`}></i>{label}
              {key === 'materials' && <span className="badge bg-secondary ms-2">{materials.length}</span>}
              {key === 'students' && <span className="badge bg-secondary ms-2">{students.length}</span>}
            </button>
          </li>
        ))}
      </ul>

      {/* ── Materials Tab ─────────────────────────────────────────────────────── */}
      {activeTab === 'materials' && (
        <div>
          {/* Upload zone */}
          <div
            className="border border-2 border-dashed rounded-3 p-4 text-center mb-4"
            style={{ borderColor: '#dee2e6', cursor: 'pointer', background: '#f8f9fa' }}
            onClick={() => fileRef.current.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { fileRef.current.files = e.dataTransfer.files; handleUpload({ target: { files: [f] } }) } }}
          >
            <input type="file" ref={fileRef} className="d-none" onChange={handleUpload}
              accept=".pdf,.docx,.doc,.pptx,.ppt,.txt,.png,.jpg,.jpeg,.gif,.bmp,.mp4,.avi,.mov,.mkv" />
            {uploading ? (
              <div>
                <div className="spinner-border text-warning mb-2" />
                <div className="progress mt-2" style={{ height: '6px' }}>
                  <div className="progress-bar bg-warning" style={{ width: `${uploadProgress}%` }} />
                </div>
                <p className="text-muted mt-2 mb-0">Uploading… {uploadProgress}%</p>
              </div>
            ) : (
              <>
                <i className="bi bi-cloud-upload display-5 text-muted"></i>
                <p className="fw-semibold mt-2 mb-1">Drop a file here or click to browse</p>
                <small className="text-muted">PDF, Word, PowerPoint, TXT, Images, Video</small>
              </>
            )}
          </div>

          {/* Materials list */}
          {materials.length === 0 ? (
            <div className="text-center text-muted py-4">
              <i className="bi bi-folder2-open fs-1"></i>
              <p className="mt-2">No materials uploaded yet</p>
            </div>
          ) : (
            <div className="list-group">
              {materials.map(m => {
                const st = STATUS_MAP[m.status] || STATUS_MAP.pending
                return (
                  <div key={m.id} className="list-group-item list-group-item-action d-flex justify-content-between align-items-center">
                    <div className="d-flex align-items-center gap-3">
                      <i className={`bi ${fileIcon(m.file_type)} fs-4`}></i>
                      <div>
                        <div className="fw-semibold">{m.original_filename}</div>
                        <small className="text-muted">
                          {m.status === 'completed' && `${m.chunk_count} chunks indexed • `}
                          {new Date(m.uploaded_at).toLocaleString()}
                        </small>
                        {m.error_message && <div className="text-danger small">{m.error_message}</div>}
                      </div>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                      <span className={`badge ${st.cls}`}>
                        <i className={`bi ${st.icon} me-1`}></i>{st.label}
                      </span>
                      <button
                        className="btn btn-outline-danger btn-sm"
                        onClick={() => handleDeleteMaterial(m.id)}
                        title="Delete"
                      >
                        <i className="bi bi-trash"></i>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Students Tab ──────────────────────────────────────────────────────── */}
      {activeTab === 'students' && (
        <div>
          {students.length === 0 ? (
            <div className="text-center text-muted py-4">
              <i className="bi bi-people fs-1"></i>
              <p className="mt-2">No students enrolled yet</p>
              <p className="small">Share the course code <strong>{course.course_code}</strong> with students</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle">
                <thead className="table-light">
                  <tr>
                    <th>#</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Enrolled</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s, i) => (
                    <tr key={s.id}>
                      <td className="text-muted">{i + 1}</td>
                      <td className="fw-semibold">{s.name}</td>
                      <td>{s.email}</td>
                      <td className="text-muted small">{new Date(s.enrolled_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Settings Tab ──────────────────────────────────────────────────────── */}
      {activeTab === 'settings' && (
        <div className="row">
          <div className="col-md-7">
            <div className="card border-0 shadow-sm">
              <div className="card-body p-4">
                <h5 className="fw-bold mb-4">Course Settings</h5>
                <form onSubmit={handleSaveSettings}>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Course Name</label>
                    <input
                      type="text"
                      className="form-control"
                      value={editForm.name || ''}
                      onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                      required
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold">Description</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      value={editForm.description || ''}
                      onChange={e => setEditForm({ ...editForm, description: e.target.value })}
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold">Assistant Hint Level</label>
                    <div className="d-flex gap-2 mt-1">
                      {[[1,'Minimal','Socratic only'],[2,'Balanced','Hints + nudges'],[3,'Generous','More guidance']].map(([v,l,s]) => (
                        <div
                          key={v}
                          className={`card flex-fill text-center p-2 border-2 ${editForm.hint_level === v ? 'border-warning bg-warning bg-opacity-10' : ''}`}
                          style={{ cursor: 'pointer' }}
                          onClick={() => setEditForm({ ...editForm, hint_level: v })}
                        >
                          <div className="fw-semibold small">{l}</div>
                          <div className="text-muted" style={{ fontSize: '0.7rem' }}>{s}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mb-4">
                    <div className="form-check form-switch">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        id="activeSwitch"
                        checked={editForm.is_active ?? course.is_active}
                        onChange={e => setEditForm({ ...editForm, is_active: e.target.checked })}
                      />
                      <label className="form-check-label" htmlFor="activeSwitch">
                        Course is active (visible to students)
                      </label>
                    </div>
                  </div>

                  <button type="submit" className="btn btn-warning fw-semibold">
                    <i className="bi bi-check-lg me-1"></i>Save Changes
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-md-5 mt-3 mt-md-0">
            <div className="card border-0 shadow-sm">
              <div className="card-body p-4">
                <h6 className="fw-bold mb-3">Course Info</h6>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span className="text-muted">Course Code</span>
                  <code className="fw-bold">{course.course_code}</code>
                </div>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span className="text-muted">Created</span>
                  <span>{new Date(course.created_at).toLocaleDateString()}</span>
                </div>
                <div className="d-flex justify-content-between py-2">
                  <span className="text-muted">Total Materials</span>
                  <span>{materials.length}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
