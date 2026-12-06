
export const DEMO_ID = '00000000-0000-4000-8000-000000000001';

let user = {
  id: DEMO_ID,
  email: 'demo@example.com',
  username: 'Демо-пользователь',
  role: 'USER',
  isConfirmed: true,
  dateOfBirth: '2000-01-01'
};

let devices = [
  'Датчик в гостиной',
  'Датчик на кухне',
  'Метеостанция'
].map((name, i) => ({
  deviceId: 'demo-' + (i + 1),
  name,
  batteryLevel: [86, 64, 18][i],
  manufacturer: 'Demo IoT',
  geolocation: 'Демонстрационная зона',
  lastDataTime: new Date().toISOString(),
  state: 'ACTIVE'
}));

let prefs = {
  emailIntervalSeconds: 3600,
  telegramIntervalSeconds: 900
};

let limits = {};

let pending = [{
  id: 'demo-request',
  hardwareId: 'demo-hardware-04',
  status: 'PENDING',
  online: true
}];

const result = (data, status = 200) => ({
  data: structuredClone(data),
  status,
  ok: status >= 200 && status < 300
});

function readings(type, id) {
  const base = {
    1: 23, 2: 48, 3: 1013,
    4: 350, 5: 3.3, 6: 0.2
  }[type] ?? 20;

  return Array.from({length: 288}, (_, i) => ({
    telemetryType: type,
    time: new Date(
      Date.now() - (i * 5 + 1) * 60000
    ).toISOString(),
    value: Number((
      base +
      Math.sin(i / 5 + id.length) * base * 0.08 +
      Math.cos(i / 3) * base * 0.02
    ).toFixed(2))
  }));
}

export async function demoApi(method, path, body) {
  const u = new URL(path, 'https://demo.invalid');
  const q = u.searchParams;
  const parts = u.pathname.split('/')
    .filter(Boolean).map(decodeURIComponent);

  const [, kind, id, sub, extra] = parts;

  const page = (rows, field) => {
    const search = (q.get('search') || '').toLowerCase();
    return rows.filter(x =>
      String(x[field]).toLowerCase().includes(search)
    ).slice(
      Number(q.get('offset') || 0),
      Number(q.get('offset') || 0) +
      Number(q.get('limit') || 1000)
    );
  };

  if (kind === 'users') {
    if (!id && method === 'GET') {
      return result(page([
        user,
        {
          id: 'demo-user-2',
          email: 'viewer@example.com',
          username: 'Наблюдатель',
          role: 'USER',
          isConfirmed: true
        }
      ], 'email'));
    }

    if (id === DEMO_ID) {
      if (sub === 'notification-preferences') {
        if (method === 'PUT') Object.assign(prefs, body);
        return result(prefs);
      }

      if (!sub && method === 'GET') return result(user);

      if (!sub && method === 'PUT') {
        Object.assign(user, body);
        return result(user);
      }
    }
  }

  if (kind === 'devices') {
    if (!id && method === 'GET') {
      return result(page(devices, 'name'));
    }

    const d = devices.find(x => x.deviceId === id);

    if (!d) {
      return result({error: 'Устройство не найдено'}, 404);
    }

    if (!sub && method === 'GET') return result(d);

    if (!sub && method === 'DELETE') {
      devices = devices.filter(x => x !== d);
      return result(null, 204);
    }

    if (sub === 'manufacturer' && method === 'PUT') {
      d.manufacturer = body.manufacturer;
      return result(d);
    }

    if (sub === 'limits') {
      if (method === 'PUT') limits[id] = body;

      return result(limits[id] ?? {
        batteryLimit: 20,
        telemetryLimits: [{
          telemetryType: 1,
          lowerBound: 18,
          upperBound: 28
        }]
      });
    }

    if (sub === 'telemetry' && method === 'GET') {
      if (extra === 'latest') {
        return result([1, 2, 3].map(
          type => readings(type, id)[0]
        ));
      }

      const rows = readings(Number(q.get('type') || 1), id);

      if (extra === 'average') {
        const filtered = rows.filter(x =>
          Date.parse(x.time) >= Date.parse(q.get('since'))
        );

        return result({
          count: filtered.length,
          average: filtered.length
            ? filtered.reduce((s, x) => s + x.value, 0)
              / filtered.length
            : null
        });
      }

      return result(rows.slice(
        0, Number(q.get('limit') || 1000)
      ));
    }
  }

  if (kind === 'provision' && id === 'user') {
    if (sub === 'list') {
      return result([
        ...pending,
        ...devices.map(d => ({
          deviceId: d.deviceId,
          status: 'APPROVED',
          online: true
        }))
      ]);
    }

    if (sub === 'key') {
      return result({
        provisioningKey: 'DEMO-KEY-NOT-VALID'
      });
    }

    if (['approve', 'reject'].includes(sub)) {
      const item = pending.find(x => x.id === body.id);

      if (!item) return result({}, 404);

      pending = pending.filter(x => x !== item);

      if (sub === 'approve') {
        devices.push({
          deviceId: 'demo-4',
          name: body.name,
          batteryLevel: 100,
          manufacturer: 'Demo IoT',
          lastDataTime: new Date().toISOString()
        });
      }

      return result(null, 204);
    }
  }

  return result({
    error: 'Операция недоступна в демонстрационном режиме'
  }, 403);
}
