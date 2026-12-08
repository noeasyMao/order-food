export class ApiError extends Error {
  constructor(message, status = 0, payload = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

function isAuthEndpoint(path) {
  return path.startsWith('/api/auth/');
}

async function request(path, options = {}) {
  const { method = 'GET', body, headers = {}, signal } = options;
  const finalHeaders = {
    Accept: 'application/json',
    ...headers
  };
  let finalBody;
  if (body !== undefined) {
    finalHeaders['Content-Type'] = 'application/json';
    finalBody = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: finalHeaders,
      body: finalBody,
      signal
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new ApiError('请求超时，请稍后再试');
    }
    throw new ApiError('无法连接服务器，请检查服务是否正在运行');
  }

  const contentType = response.headers.get('content-type') || '';
  let payload = null;
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok || !payload?.ok) {
    const message = payload?.message || `请求失败（${response.status}）`;
    if (response.status === 401 && !isAuthEndpoint(path)) {
      window.dispatchEvent(new CustomEvent('app:auth-expired'));
    }
    throw new ApiError(message, response.status, payload);
  }

  return payload.data;
}

export const api = {
  get(path, options = {}) {
    return request(path, { ...options, method: 'GET' });
  },
  post(path, body, options = {}) {
    return request(path, { ...options, method: 'POST', body });
  },
  put(path, body, options = {}) {
    return request(path, { ...options, method: 'PUT', body });
  },
  patch(path, body, options = {}) {
    return request(path, { ...options, method: 'PATCH', body });
  },
  delete(path, options = {}) {
    return request(path, { ...options, method: 'DELETE' });
  }
};

export function queryString(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
