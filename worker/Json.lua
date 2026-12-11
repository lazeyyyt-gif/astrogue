local Json = {}

local function encodeString(s)
  local out = {"\""}
  for i = 1, #s do
    local c = s:sub(i, i)
    local b = string.byte(c)
    if c == "\"" then out[#out + 1] = "\\\""
    elseif c == "\\" then out[#out + 1] = "\\\\"
    elseif c == "\n" then out[#out + 1] = "\\n"
    elseif c == "\r" then out[#out + 1] = "\\r"
    elseif c == "\t" then out[#out + 1] = "\\t"
    elseif b < 32 then out[#out + 1] = string.format("\\u%04x", b)
    else out[#out + 1] = c end
  end
  out[#out + 1] = "\""
  return table.concat(out)
end

local function isArray(t)
  local n = #t
  if n == 0 then
    return next(t) == nil
  end
  for k in pairs(t) do
    if type(k) ~= "number" or k < 1 or k > n or k ~= math.floor(k) then
      return false
    end
  end
  return true
end

function Json.encode(v)
  local t = type(v)
  if v == nil then return "null"
  elseif t == "boolean" then return v and "true" or "false"
  elseif t == "number" then
    if v ~= v or v == math.huge or v == -math.huge then return "null" end
    if v == math.floor(v) and math.abs(v) < 1e15 then
      return string.format("%d", v)
    end
    return string.format("%.10g", v)
  elseif t == "string" then
    return encodeString(v)
  elseif t == "table" then
    if isArray(v) then
      local parts = {}
      for i = 1, #v do parts[i] = Json.encode(v[i]) end
      return "[" .. table.concat(parts, ",") .. "]"
    else
      local parts = {}
      for k, val in pairs(v) do
        parts[#parts + 1] = encodeString(tostring(k)) .. ":" .. Json.encode(val)
      end
      return "{" .. table.concat(parts, ",") .. "}"
    end
  end
  return "null"
end

local function decodeError(msg)
  error("json decode: " .. msg, 0)
end

local function skipWhitespace(s, i)
  local n = #s
  while i <= n do
    local c = s:sub(i, i)
    if c == " " or c == "\t" or c == "\n" or c == "\r" then
      i = i + 1
    else
      break
    end
  end
  return i
end

local function decodeUtf8(code)
  if code < 0x80 then return string.char(code) end
  local bytes = {}
  if code < 0x800 then
    bytes[1] = string.char(192 + math.floor(code / 64))
    bytes[2] = string.char(128 + code % 64)
  elseif code < 0x10000 then
    bytes[1] = string.char(224 + math.floor(code / 4096))
    bytes[2] = string.char(128 + math.floor(code / 64) % 64)
    bytes[3] = string.char(128 + code % 64)
  else
    bytes[1] = string.char(240 + math.floor(code / 262144))
    bytes[2] = string.char(128 + math.floor(code / 4096) % 64)
    bytes[3] = string.char(128 + math.floor(code / 64) % 64)
    bytes[4] = string.char(128 + code % 64)
  end
  return table.concat(bytes)
end

local decodeValue

local function decodeString(s, i)
  local parts = {}
  local n = #s
  i = i + 1
  while i <= n do
    local c = s:sub(i, i)
    if c == "\"" then
      return table.concat(parts), i + 1
    elseif c == "\\" then
      local e = s:sub(i + 1, i + 1)
      if e == "n" then parts[#parts + 1] = "\n"; i = i + 2
      elseif e == "r" then parts[#parts + 1] = "\r"; i = i + 2
      elseif e == "t" then parts[#parts + 1] = "\t"; i = i + 2
      elseif e == "b" then parts[#parts + 1] = "\b"; i = i + 2
      elseif e == "f" then parts[#parts + 1] = "\f"; i = i + 2
      elseif e == "\"" then parts[#parts + 1] = "\""; i = i + 2
      elseif e == "\\" then parts[#parts + 1] = "\\"; i = i + 2
      elseif e == "/" then parts[#parts + 1] = "/"; i = i + 2
      elseif e == "u" then
        local hex = s:sub(i + 2, i + 5)
        local code = tonumber(hex, 16)
        if not code then decodeError("bad unicode escape") end
        if code >= 0xD800 and code <= 0xDBFF and s:sub(i + 6, i + 6) == "\\" and s:sub(i + 7, i + 7) == "u" then
          local lowHex = s:sub(i + 8, i + 11)
          local low = tonumber(lowHex, 16)
          if low and low >= 0xDC00 and low <= 0xDFFF then
            code = 0x10000 + (code - 0xD800) * 0x400 + (low - 0xDC00)
            i = i + 12
          else
            i = i + 6
          end
        else
          i = i + 6
        end
        parts[#parts + 1] = decodeUtf8(code)
      else
        decodeError("bad escape")
      end
    else
      parts[#parts + 1] = c
      i = i + 1
    end
  end
  decodeError("unterminated string")
end

local function decodeNumber(s, i)
  local chunk = s:match("^[-+]?%.?[0-9]+[eE][-+]?[0-9]+", i) or s:match("^[-+]?[0-9]+%.?[0-9]*[eE][-+]?[0-9]+", i) or s:match("^[-+]?[0-9]+%.?[0-9]*", i) or s:match("^[-+]?%.[0-9]+", i)
  if not chunk then decodeError("bad number") end
  return tonumber(chunk), i + #chunk
end

decodeValue = function(s, i)
  i = skipWhitespace(s, i)
  local c = s:sub(i, i)
  if c == "{" then
    local obj = {}
    i = skipWhitespace(s, i + 1)
    if s:sub(i, i) == "}" then return obj, i + 1 end
    while true do
      i = skipWhitespace(s, i)
      local key
      if s:sub(i, i) == "\"" then
        key, i = decodeString(s, i)
      else
        decodeError("expected object key")
      end
      i = skipWhitespace(s, i)
      if s:sub(i, i) ~= ":" then decodeError("expected colon") end
      local val
      val, i = decodeValue(s, i + 1)
      obj[key] = val
      i = skipWhitespace(s, i)
      local d = s:sub(i, i)
      if d == "," then i = i + 1
      elseif d == "}" then return obj, i + 1
      else decodeError("expected comma or brace") end
    end
  elseif c == "[" then
    local arr = {}
    i = skipWhitespace(s, i + 1)
    if s:sub(i, i) == "]" then return arr, i + 1 end
    while true do
      local val
      val, i = decodeValue(s, i)
      arr[#arr + 1] = val
      i = skipWhitespace(s, i)
      local d = s:sub(i, i)
      if d == "," then i = i + 1
      elseif d == "]" then return arr, i + 1
      else decodeError("expected comma or bracket") end
    end
  elseif c == "\"" then
    return decodeString(s, i)
  elseif c == "t" then
    if s:sub(i, i + 3) == "true" then return true, i + 4 end
    decodeError("bad literal")
  elseif c == "f" then
    if s:sub(i, i + 4) == "false" then return false, i + 5 end
    decodeError("bad literal")
  elseif c == "n" then
    if s:sub(i, i + 3) == "null" then return nil, i + 4 end
    decodeError("bad literal")
  else
    return decodeNumber(s, i)
  end
end

function Json.decode(s)
  if type(s) ~= "string" or #s == 0 then return nil end
  local ok, v, i = pcall(decodeValue, s, 1)
  if not ok then return nil end
  return v
end

return Json
