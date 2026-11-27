import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import net from 'node:net'

// digiCamControl's web server (127.0.0.1:5513) sends HTTP replies that Node's parser rejects
// (HPE_UNEXPECTED_CONTENT_LENGTH) and has no CORS headers. This proxy talks to it over a plain socket,
// reads the reply itself, and hands the browser a clean response at /dcc.
function dccProxy(req, res) {
  const sock = net.connect(5513, '127.0.0.1')
  const chunks = []
  let finished = false
  let failure = null

  const split = () => {
    const raw = Buffer.concat(chunks)
    const sep = raw.indexOf('\r\n\r\n')
    if (sep < 0) return null
    const lines = raw.toString('latin1', 0, sep).split('\r\n')
    const headers = {}
    for (const line of lines.slice(1)) {
      const i = line.indexOf(':')
      if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim()
    }
    const body = raw.subarray(sep + 4)
    const status = parseInt(lines[0].split(' ')[1], 10) || 502
    const chunked =
      /chunked/i.test(headers['transfer-encoding'] || '') && /^[0-9a-f]+(;[^\r\n]*)?\r\n/i.test(body.toString('latin1', 0, 24))
    const length = headers['content-length'] !== undefined ? parseInt(headers['content-length'], 10) : null
    return { status, headers, body, chunked, length }
  }

  const complete = () => {
    const m = split()
    if (!m) return false
    if (m.chunked) return m.body.toString('latin1', Math.max(0, m.body.length - 5)) === '0\r\n\r\n'
    if (m.length !== null) return m.body.length >= m.length
    return false // no length: wait for the connection to close
  }

  const decode = (m) => {
    if (m.chunked) {
      const out = []
      let i = 0
      while (i < m.body.length) {
        const eol = m.body.indexOf('\r\n', i)
        if (eol < 0) break
        const size = parseInt(m.body.toString('latin1', i, eol).split(';')[0].trim(), 16)
        if (!size) break
        out.push(m.body.subarray(eol + 2, eol + 2 + size))
        i = eol + 2 + size + 2
      }
      return Buffer.concat(out)
    }
    return m.length !== null ? m.body.subarray(0, m.length) : m.body
  }

  const finish = () => {
    if (finished) return
    finished = true
    sock.destroy()
    const m = split()
    if (!m) {
      res.writeHead(502, { 'Content-Type': 'text/plain' })
      res.end(`proxy error ${failure?.code || failure?.message || 'empty reply from digiCamControl'}`)
      return
    }
    const headers = { ...m.headers }
    for (const h of ['transfer-encoding', 'content-length', 'connection', 'keep-alive']) delete headers[h]
    res.writeHead(m.status, headers)
    res.end(decode(m))
  }

  sock.setTimeout(20000, finish)
  sock.on('connect', () => sock.write(`GET ${req.url || '/'} HTTP/1.1\r\nHost: 127.0.0.1:5513\r\nConnection: close\r\nAccept-Encoding: identity\r\n\r\n`))
  sock.on('data', (d) => {
    chunks.push(d)
    if (complete()) finish()
  })
  sock.on('error', (e) => {
    failure = e
    finish()
  })
  sock.on('close', finish)
}

const dcc = () => ({
  name: 'dcc-proxy',
  // braces on purpose: returning the middleware stack would make Vite treat it as a post hook
  configureServer(server) {
    server.middlewares.use('/dcc', dccProxy)
  },
  configurePreviewServer(server) {
    server.middlewares.use('/dcc', dccProxy)
  },
})

export default defineConfig({ plugins: [react(), dcc()] })