use catchlight_core::Model;
use catchlight_core::extension::{DecodeError, Extension, IdRef, Payload, RawExtension};
use serde_json::{Map, Value};

pub const KEY: &str = "nodemode.toonity";
pub const VERSION: u32 = 1;

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Toonity {
    refs: Vec<IdRef>,
    payload: Map<String, Value>,
}

impl Toonity {
    #[must_use]
    pub const fn payload(&self) -> &Map<String, Value> {
        &self.payload
    }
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
