async function readJson(response) {
  try {
    return await response.json();
  } catch {
    throw new Error('server');
  }
}

export async function readServerSession() {
  let response;
  try {
    response = await fetch('/api/session', {cache: 'no-store'});
  } catch {
    throw new Error('network');
  }

  const result = await readJson(response);
  if (!response.ok) {
    throw new Error(response.status === 503 ? 'unavailable' : 'server');
  }
  if (result?.ok !== true || typeof result.authenticated !== 'boolean') {
    throw new Error('server');
  }
  return result?.authenticated === true;
}

export async function createServerSession(user, rememberMe) {
  const request = async () => fetch('/api/session', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({token: await user.getIdToken(true), rememberMe: rememberMe === true}),
  });

  let response;
  try {
    response = await request();
  } catch {
    throw new Error('network');
  }

  let result = await readJson(response);
  if (response.ok && result?.refresh) {
    try {
      response = await request();
      result = await readJson(response);
    } catch (error) {
      if (error.message === 'server') throw error;
      throw new Error('network');
    }
  }

  if (!response.ok || result?.ok !== true) {
    if (response.status === 401) throw new Error('invalid');
    if (response.status === 403) throw new Error('denied');
    if (response.status === 429) throw new Error('limited');
    if (response.status === 503) throw new Error('unavailable');
    throw new Error('server');
  }
}
