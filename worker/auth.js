const encoder = new TextEncoder()
const base32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const random = (n) => crypto.getRandomValues(new Uint8Array(n))
const to64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
const from64 = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
async function recoverySet() {
  const codes = Array.from({ length: 8 }, () =>
    Array.from(random(8), (value) => value.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  )
  return { codes, hashes: await Promise.all(codes.map(digest)) }
}
async function digest(token) {
  return to64(await crypto.subtle.digest('SHA-256', encoder.encode(token)))
}
const keyOf = (env) =>
  crypto.subtle.importKey('raw', from64(env.RENT_A_COS_MFA_KEY), 'AES-GCM', false, [
    'encrypt',
    'decrypt'
  ])
export async function seal(env, secret, label) {
  const iv = random(12),
    key = await keyOf(env)
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(label) },
    key,
    encoder.encode(secret)
  )
  return to64(iv) + '.' + to64(cipher)
}
export async function reveal(env, seed, label) {
  const [iv, bytes] = seed.split('.').map(from64)
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: encoder.encode(label) },
      await keyOf(env),
      bytes
    )
  )
}
export async function otp(secret, counter) {
  const bits = Array.from(secret, (x) => base32.indexOf(x).toString(2).padStart(5, '0')).join('')
  const key = await crypto.subtle.importKey(
    'raw',
    Uint8Array.from(bits.match(/.{8}/g), (s) => parseInt(s, 2)),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  )
  const buf = new ArrayBuffer(8)
  new DataView(buf).setBigUint64(0, BigInt(counter))
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf))
  return String((new DataView(sig.buffer).getUint32(sig[19] & 15) & 0x7fffffff) % 1000000).padStart(
    6,
    '0'
  )
}
async function hashPassword(password, salt, iterations = 600000) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits'
  ])
  return to64(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: from64(salt), iterations },
      key,
      256
    )
  )
}
async function googleProof(token, env, m) {
  try {
    const [head, body, signature] = token.split('.')
    const unpack = (x) => from64(x.replaceAll('-', '+').replaceAll('_', '/'))
    const decode = (x) => JSON.parse(new TextDecoder().decode(unpack(x)))
    const h = decode(head),
      p = decode(body)
    if (
      h.alg !== 'RS256' ||
      !['accounts.google.com', 'https://accounts.google.com'].includes(p.iss) ||
      p.aud !== env.GOOGLE_CLIENT_ID ||
      !Number.isFinite(p.exp) ||
      p.exp * 1000 <= Date.now() ||
      p.nonce !== m.nonce ||
      p.email_verified !== true ||
      p.email.toLowerCase() !== m.email
    )
      return false
    const { keys } = await (await fetch('https://www.googleapis.com/oauth2/v3/certs')).json()
    const key = await crypto.subtle.importKey(
      'jwk',
      keys.find((k) => k.kid === h.kid),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    )
    return await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      unpack(signature),
      encoder.encode(head + '.' + body)
    )
  } catch {
    return false
  }
}
export async function authenticate(s, role, req, a, env) {
  const now = Date.now(),
    token = req.headers.get('X-Rent-A-Cos-Auth') || req.headers.get('X-Lotus-Auth')
  const hash = token && (await digest(token))
  const demo = env.RENT_A_COS_DEMO === 'true' && !env.PAYMONGO_SECRET_KEY?.startsWith('sk_live_')
  const member =
    hash &&
    s.members.find(
      (m) =>
        (demo || !m.email.endsWith('@lotus.test')) &&
        m.role === role &&
        m.token === hash &&
        m.expires > now &&
        !m.suspended &&
        !m.banned
    )
  const base = {
    authenticated: !!member,
    member,
    demo,
    google: env.GOOGLE_CLIENT_ID || '',
    emailOTP: !!(env.RESEND_API_KEY && env.RENT_A_COS_SENDER)
  }
  const fail = (error, changed = false) => ({ ...base, error, changed })
  if (a.type === 'logout') {
    if (member) delete member.token
    return { ...base, authenticated: false, member: null, changed: !!member }
  }
  if (
    ![
      'login',
      'register',
      'email',
      'begin',
      'unlock',
      'resend',
      'reset-start',
      'reset-finish',
      'recovery-codes'
    ].includes(a.type)
  )
    return base
  const admin = role === 'Admin'
  const email = admin
    ? 'admin'
    : String(a.email || '')
        .trim()
        .toLowerCase()
  if (!admin && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180))
    return fail('Enter a valid email address.')
  if (!demo && email.endsWith('@lotus.test')) return fail('Test accounts are disabled on this service.')
  let m = s.members.find((x) => x.email === email && x.role === role)
  if (m?.banned) return fail('This account is banned. Contact the administrator.')
  if (m?.suspended) return fail('This account is suspended. Contact the administrator.')
  if (m?.cooldown > now) return fail('Too many attempts. Try again in five minutes.')
  function failed(message) {
    const account = m || member
    if (account) {
      account.failed = (account.failed || 0) + 1
      if (account.failed >= 5) {
        account.failed = 0
        account.cooldown = now + 300000
      }
    }
    return fail(message, !!account)
  }
  const demoMail = demo && email.endsWith('@lotus.test')
  async function sendCode() {
    if (!demoMail && !base.emailOTP) return {}
    if (!demoMail && m.sent && now - m.sent < 45000) return { delivery: 'recent' }
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000))
    if (!demoMail) {
      const res = await fetch('https://api.resend.com/emails', {
        signal: AbortSignal.timeout(9000),
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.RESEND_API_KEY },
        body: JSON.stringify({
          from: env.RENT_A_COS_SENDER,
          to: [email],
          subject: 'Rent-A-Cos verification',
          text: 'Your email verification code is ' + code + '. It expires in ten minutes.'
        })
      }).catch(() => null)
      if (!res?.ok) return { delivery: 'failed' }
    }
    m.proof = await digest(code + m.uid + env.RENT_A_COS_MFA_KEY)
    m.sent = now
    return demoMail ? { demoCode: code } : { delivery: 'sent' }
  }
  if (a.type === 'reset-start') {
    if (admin || !m || !m.verifiedEmail)
      return { ...base, resetStarted: true, challenge: to64(random(32)) }
    if (!demoMail && !base.emailOTP)
      return fail('Password reset email is not configured. Contact the administrator.')
    const challenge = to64(random(32))
    m.resetChallenge = await digest(challenge)
    m.resetUntil = now + 600000
    const mail = await sendCode()
    return { ...base, changed: true, challenge, resetStarted: true, ...mail }
  }
  if (a.type === 'reset-finish') {
    if (
      !m ||
      !m.verifiedEmail ||
      !a.challenge ||
      m.resetChallenge !== (await digest(a.challenge)) ||
      m.resetUntil < now ||
      !m.proof ||
      now - m.sent > 600000 ||
      m.proof !== (await digest(a.proof + m.uid + env.RENT_A_COS_MFA_KEY))
    )
      return failed('The reset code is incorrect or expired. Request a new one.')
    if (typeof a.password !== 'string' || a.password.length < 10 || a.password.length > 120)
      return fail('Use a password of 10–120 characters.')
    m.salt = to64(random(16))
    m.iterations = 600000
    try {
      m.password = await hashPassword(a.password, m.salt, m.iterations)
    } catch (error) {
      if (!/iteration|100000/i.test(error.message)) throw error
      m.iterations = 100000
      m.password = await hashPassword(a.password, m.salt, m.iterations)
    }
    delete m.token
    delete m.resetChallenge
    delete m.proof
    delete m.challenge
    m.failed = 0
    return { ...base, changed: true, resetComplete: true }
  }
  if (a.type === 'recovery-codes') {
    if (!member) return fail('Sign in before creating recovery codes.')
    if (!member.seed || !/^\d{6}$/.test(a.code || ''))
      return fail('Enter a current authenticator code to replace recovery codes.')
    const secret = await reveal(env, member.seed, member.uid)
    const step = Math.floor(now / 30000)
    let match = 0
    for (const counter of [step - 1, step, step + 1])
      if (counter > (member.last || 0) && a.code === (await otp(secret, counter))) match = counter
    if (!match) return failed('Enter a fresh authenticator code.')
    member.last = match
    member.failed = 0
    const { codes, hashes } = await recoverySet()
    member.recoveryCodes = hashes
    return { ...base, changed: true, recoveryCodes: codes }
  }
  if (a.type === 'register' || a.type === 'login') {
    if (typeof a.password !== 'string' || a.password.length > 120) return fail('Invalid password.')
    if (a.type === 'register' || (admin && !m)) {
      if (m) return fail('This account already exists. Log in instead.')
      if (
        admin &&
        (!env.RENT_A_COS_ADMIN_SETUP_HASH ||
          (await digest(String(a.setup || ''))) !== env.RENT_A_COS_ADMIN_SETUP_HASH)
      )
        return fail('Administrator credentials required.')
      if (!admin && !demoMail && !base.google && !base.emailOTP)
        return fail(
          demo
            ? 'Email delivery is not configured. Use a test address ending in @lotus.test.'
            : 'Email verification is not configured. Please contact the administrator.'
        )
      if (a.password.length < 10) return fail('Use at least 10 characters.')
      const salt = to64(random(16))
      let iterations = 600000,
        hash
      try {
        hash = await hashPassword(a.password, salt, iterations)
      } catch (error) {
        // Some edge Web Crypto implementations cap PBKDF2 at 100,000 iterations.
        if (!/iteration|100000/i.test(error.message)) throw error
        iterations = 100000
        hash = await hashPassword(a.password, salt, iterations)
      }
      m = {
        email,
        role,
        uid: crypto.randomUUID(),
        salt,
        iterations,
        password: hash,
        verifiedEmail: admin
      }
      s.members.push(m)
    } else {
      const test = await hashPassword(a.password, m?.salt || to64(random(16)), m?.iterations)
      if (!m || m.password !== test) return failed('Check your email, password and account type.')
    }
    const challenge = to64(random(32))
    m.challenge = await digest(challenge)
    m.until = now + 900000
    m.nonce = crypto.randomUUID()
    const mail = m.verifiedEmail ? {} : await sendCode()
    return {
      ...base,
      changed: true,
      challenge,
      verifiedEmail: m.verifiedEmail,
      enrolled: m.enrolled,
      nonce: m.nonce,
      ...mail
    }
  }
  if (!m || !a.challenge || m.challenge !== (await digest(a.challenge)) || m.until < now)
    return fail('Your sign-in expired. Please log in again.')
  if (a.type === 'resend' && !m.verifiedEmail) return { ...base, changed: true, ...(await sendCode()) }
  if (a.type === 'email' && !m.verifiedEmail) {
    if (a.googleToken) {
      if (!base.google || !(await googleProof(a.googleToken, env, m)))
        return failed('Please use the verified Google account matching your email.')
    } else if (
      !m.proof ||
      now - m.sent > 600000 ||
      m.proof !== (await digest(a.proof + m.uid + env.RENT_A_COS_MFA_KEY))
    )
      return failed('Incorrect or expired email code.')
    m.verifiedEmail = true
    delete m.proof
    delete m.sent
    return { ...base, changed: true, verifiedEmail: true }
  }
  if (!m.verifiedEmail) return fail('Verify your email first.')
  if (a.type === 'begin') {
    if (m.enrolled) return { ...base, enrolled: true }
    const secret = Array.from(random(32), (x) => base32[x % 32]).join('')
    m.seed = await seal(env, secret, m.uid)
    return { ...base, changed: true, secret }
  }
  if (a.type === 'unlock' && m.seed) {
    const secret = await reveal(env, m.seed, m.uid),
      step = Math.floor(now / 30000)
    let match = 0
    for (const c of [step - 1, step, step + 1])
      if (c > (m.last || 0) && a.code === (await otp(secret, c))) match = c
    let recovered = false
    if (!match && typeof a.code === 'string') {
      const codeHash = await digest(a.code.trim().toUpperCase())
      const index = (m.recoveryCodes || []).indexOf(codeHash)
      if (index >= 0) {
        m.recoveryCodes.splice(index, 1)
        recovered = true
      }
    }
    if (!match && !recovered)
      return failed('Invalid or already used code. Enter a fresh authenticator or recovery code.')
    const access = to64(random(32))
    const firstEnrollment = !m.enrolled
    Object.assign(m, {
      last: match || m.last || 0,
      enrolled: true,
      failed: 0,
      token: await digest(access),
      expires: now + 3600000
    })
    delete m.challenge
    if (!m.id) {
      m.id = admin
        ? 'admin'
        : demoMail && role === 'Owner' && email === 'store@lotus.test'
          ? 'studio'
          : crypto.randomUUID()
      if (!admin) {
        let person = s.people.find((p) => p.id === m.id)
        if (!person) {
          person = { id: m.id, name: '' }
          s.people.push(person)
        }
        Object.assign(person, { uid: m.uid, role, verification: 'Unverified', email: m.email })
      }
    }
    const userAgent = (req.headers.get('User-Agent') || 'Unknown browser').slice(0, 200)
    m.loginHistory ||= []
    const previous = m.loginHistory[0]
    m.loginHistory.unshift({ at: now, userAgent: userAgent.slice(0, 200) })
    m.loginHistory = m.loginHistory.slice(0, 20)
    if (previous && previous.userAgent !== userAgent && role !== 'Admin') {
      s.notes ||= []
      s.notes.unshift({
        id: crypto.randomUUID(),
        to: m.id,
        role,
        message: 'A sign-in from a new browser was recorded. If this was not you, reset your password.',
        at: now,
        read: false
      })
      s.notes = s.notes.slice(0, 1500)
    }
    const codes = firstEnrollment ? await recoverySet() : null
    if (codes) m.recoveryCodes = codes.hashes
    return {
      ...base,
      authenticated: true,
      changed: true,
      member: m,
      access,
      recoveryCodes: codes?.codes
    }
  }
  return fail('Start the sign-in process again.')
}
