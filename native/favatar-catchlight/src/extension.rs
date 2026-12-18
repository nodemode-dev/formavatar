use catchlight_core::extension::{
    DecodeError, Extension, IdRef, Payload, RawExtension, RemovedRef,
};
use catchlight_core::{Model, NodeId};
use serde_json::{Map, Value};
use toonity_core::Doc;

pub const KEY: &str = "nodemode.toonity";
pub const VERSION: u32 = 1;

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Toonity {
    refs: Vec<IdRef>,
    payload: Map<String, Value>,
}

const ID_KEYS: [&str; 3] = ["node", "parent", "drawing"];
const ID_LISTS: [&str; 1] = ["drawings"];
const REF: &str = "#ref:";

fn swap_ids(value: &mut Value, each: &mut dyn FnMut(&str) -> Option<String>) {
    match value {
        Value::Object(map) => {
            for (key, v) in map.iter_mut() {
                match v {
                    Value::String(s) if ID_KEYS.contains(&key.as_str()) => {
                        if let Some(new) = each(s) {
                            *s = new;
                        }
                    }
                    Value::Array(items) if ID_LISTS.contains(&key.as_str()) => {
                        for item in items.iter_mut() {
                            if let Value::String(s) = item
                                && let Some(new) = each(s)
                            {
                                *s = new;
                            }
                        }
                    }
                    other => swap_ids(other, each),
                }
            }
        }
        Value::Array(items) => {
            for item in items {
                swap_ids(item, each);
            }
        }
        _ => {}
    }
}

impl Toonity {
    #[must_use]
    pub const fn payload(&self) -> &Map<String, Value> {
        &self.payload
    }

    pub fn doc(&self) -> Result<Doc, String> {
        let Some(stored) = self.payload.get("doc") else {
            return Ok(Doc::default());
        };
        let mut value = stored.clone();
        let refs = &self.refs;
        swap_ids(&mut value, &mut |s: &str| {
            let k: usize = s.strip_prefix(REF)?.parse().ok()?;
            match refs.get(k)? {
                IdRef::Node(id) | IdRef::Removed(RemovedRef::Node(id)) => {
                    Some(id.as_str().to_string())
                }
                _ => None,
            }
        });
        Doc::from_value(value).map_err(|why| why.to_string())
    }

    pub fn with_doc(model: &Model, doc: &Doc) -> Result<Self, String> {
        doc.check().map_err(|why| why.to_string())?;
        let mut value = doc.to_value().map_err(|why| why.to_string())?;
        let mut refs: Vec<IdRef> = Vec::new();
        swap_ids(&mut value, &mut |s: &str| {
            let id = NodeId::new(s).ok()?;
            model.node(&id)?;
            let k = match refs.iter().position(|r| *r == IdRef::Node(id.clone())) {
                Some(k) => k,
                None => {
                    refs.push(IdRef::Node(id));
                    refs.len() - 1
                }
            };
            Some(format!("{REF}{k}"))
        });
        let mut payload = Map::new();
        payload.insert("doc".to_string(), value);
        Ok(Self { refs, payload })
    }
}

pub fn read(model: &Model) -> Result<Option<Doc>, String> {
    if !model.extensions().contains_key(KEY) {
        return Ok(None);
    }
    let ext = model
        .extension::<Toonity>()
        .map_err(|why| format!("the character's {KEY} data cannot be read: {why}"))?;
    ext.doc().map(Some)
}

pub fn write(model: &mut Model, doc: &Doc) -> Result<(), String> {
    let ext = Toonity::with_doc(model, doc)?;
    let slot = model
        .extension_or_default::<Toonity>()
        .map_err(|why| why.to_string())?;
    *slot = ext;
    Ok(())
}

impl Extension for Toonity {
    const KEY: &'static str = KEY;
    const VERSION: u32 = VERSION;

    fn decode(raw: RawExtension) -> Result<Self, DecodeError> {
        let payload = match raw.payload {
            Payload::Json(Value::Object(map)) => map,
            Payload::Json(_) => {
                return Err(DecodeError::new("its payload is not a JSON object"));
            }
            Payload::Bytes(_) => return Err(DecodeError::new("its payload is bytes, not JSON")),
        };
        Ok(Self {
            refs: raw.refs,
            payload,
        })
    }

    fn encode(&self) -> RawExtension {
        RawExtension {
            version: VERSION,
            refs: self.refs.clone(),
            payload: Payload::Json(Value::Object(self.payload.clone())),
        }
    }

    fn refs(&self) -> &[IdRef] {
        &self.refs
    }

    fn refs_mut(&mut self) -> &mut [IdRef] {
        &mut self.refs
    }
}

#[must_use]
pub fn present(model: &Model) -> Option<u32> {
    model
        .extensions()
        .get(KEY)
        .map(|_| model.extension::<Toonity>().map_or(0, |_| VERSION))
}

pub fn mark(model: &mut Model) -> Result<bool, String> {
    if model.extensions().contains_key(KEY) {
        model
            .extension::<Toonity>()
            .map_err(|why| format!("the character's {KEY} data cannot be read: {why}"))?;
        return Ok(false);
    }
    model
        .extension_or_default::<Toonity>()
        .map_err(|why| why.to_string())?;
    Ok(true)
}
