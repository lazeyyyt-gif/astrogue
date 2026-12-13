class DatabaseClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async request(path, options = {}) {
    const response = await fetch(this.baseUrl + path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      signal: AbortSignal.timeout(5000)
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error || 'Database service returned HTTP ' + response.status);
    }
    return result;
  }

  profilePath(profileId) {
    return '/api/profiles/' + encodeURIComponent(profileId);
  }

  async initialize(profileId, localSlots, localProgression) {
    await this.request('/health');

    const basePath = this.profilePath(profileId);
    let slots = await this.request(basePath + '/save-slots');

    for (const item of localSlots) {
      const slot = Math.floor(Number(item.slot) || 0);
      if (slot < 1 || slot > 3 || !item.data) continue;
      if (!slots.some(saved => Number(saved.slot) === slot)) {
        await this.storeSaveSlot(profileId, slot, item.data);
      }
    }

    const savedProgression = await this.request(basePath + '/progression');
    if (savedProgression.payload === null && localProgression !== null) {
      await this.persistProgression(profileId, localProgression);
      return localProgression;
    }
    return savedProgression.payload;
  }

  listSaveSlots(profileId) {
    return this.request(this.profilePath(profileId) + '/save-slots');
  }

  storeSaveSlot(profileId, slot, data) {
    return this.request(this.profilePath(profileId) + '/save-slots/' + slot, {
      method: 'PUT',
      body: JSON.stringify({ data })
    });
  }

  removeSaveSlot(profileId, slot) {
    return this.request(this.profilePath(profileId) + '/save-slots/' + slot, {
      method: 'DELETE'
    });
  }

  persistProgression(profileId, payload) {
    return this.request(this.profilePath(profileId) + '/progression', {
      method: 'PUT',
      body: JSON.stringify({ payload })
    });
  }
}

module.exports = DatabaseClient;
