local WorkerFactory = {
  services = {},
}

function WorkerFactory.register(service)
  service.factory = WorkerFactory
  WorkerFactory.services[service.name] = service
end

function WorkerFactory.get(name)
  local service = WorkerFactory.services[name]
  if not service then
    error("service not found: " .. name)
  end
  if not service.initialized then
    service:initialize()
    service.initialized = true
  end
  return service
end

return WorkerFactory
