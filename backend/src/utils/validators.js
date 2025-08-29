// backend/src/utils/validators.js

function assert(cond, message) {
  if (!cond) {
    const err = new Error(message);
    err.status = 400;
    throw err;
  }
}

function isEmail(s) {
  return typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

export function validateRegister(body) {
  const { name, email, password } = body || {};
  assert(typeof name === 'string' && name.trim().length >= 2, 'Nome inválido');
  assert(isEmail(email), 'Email inválido');
  assert(typeof password === 'string' && password.length >= 6, 'Senha deve ter ao menos 6 caracteres');
  return { name: name.trim(), email: email.toLowerCase().trim(), password: password.trim() };
}

export function validateLogin(body) {
  const { email, password } = body || {};
  assert(isEmail(email), 'Email inválido');
  assert(typeof password === 'string' && password.length >= 6, 'Senha inválida');
  return { email: email.toLowerCase().trim(), password: password.trim() };
}

export function validatePetCreate(body) {
  const { name, species, age, breed, notes } = body || {};
  assert(typeof name === 'string' && name.trim().length >= 2, 'Nome do pet inválido');
  assert(['dog', 'cat', 'bird', 'other'].includes(species), 'Espécie inválida');
  if (age !== undefined) {
    const n = Number(age);
    assert(!Number.isNaN(n) && n >= 0 && n <= 100, 'Idade inválida');
  }
  const out = {
    name: name.trim(),
    species,
    age: age !== undefined ? Number(age) : undefined,
    breed: typeof breed === 'string' ? breed.trim() : undefined,
    notes: typeof notes === 'string' ? notes.trim() : undefined,
  };
  return out;
}

export function validatePetUpdate(body) {
  const out = {};
  if ('name' in body) {
    assert(typeof body.name === 'string' && body.name.trim().length >= 2, 'Nome inválido');
    out.name = body.name.trim();
  }
  if ('species' in body) {
    assert(['dog', 'cat', 'bird', 'other'].includes(body.species), 'Espécie inválida');
    out.species = body.species;
  }
  if ('age' in body) {
    const n = Number(body.age);
    assert(!Number.isNaN(n) && n >= 0 && n <= 100, 'Idade inválida');
    out.age = n;
  }
  if ('breed' in body) {
    assert(typeof body.breed === 'string', 'Raça inválida');
    out.breed = body.breed.trim();
  }
  if ('notes' in body) {
    assert(typeof body.notes === 'string', 'Observações inválidas');
    out.notes = body.notes.trim();
  }
  assert(Object.keys(out).length > 0, 'Nada para atualizar');
  return out;
}

export function validateChatPrompt(body) {
  const { prompt, model, temperature, system, context } = body || {};
  assert(typeof prompt === 'string' && prompt.trim().length > 0, 'Prompt é obrigatório');
  const t = temperature !== undefined ? Number(temperature) : 0.2;
  assert(!Number.isNaN(t) && t >= 0 && t <= 1.5, 'Temperature inválida');
  return {
    prompt: prompt.trim(),
    model: typeof model === 'string' && model.trim() ? model.trim() : undefined,
    temperature: t,
    system: typeof system === 'string' ? system.trim() : undefined,
    context: Array.isArray(context) ? context : undefined,
  };
}
