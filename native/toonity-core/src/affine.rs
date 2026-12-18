use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Affine(pub [f32; 6]);

impl Default for Affine {
    fn default() -> Self {
        Self::IDENTITY
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Parts {
    pub x: f32,
    pub y: f32,
    pub angle: f32,
    pub sx: f32,
    pub sy: f32,
    pub shear: f32,
}

impl Affine {
    pub const IDENTITY: Self = Self([1.0, 0.0, 0.0, 1.0, 0.0, 0.0]);

    #[must_use]
    pub const fn translate(x: f32, y: f32) -> Self {
        Self([1.0, 0.0, 0.0, 1.0, x, y])
    }

    #[must_use]
    pub fn rotate(angle: f32) -> Self {
        let (s, c) = angle.sin_cos();
        Self([c, s, -s, c, 0.0, 0.0])
    }

    #[must_use]
    pub const fn scale(sx: f32, sy: f32) -> Self {
        Self([sx, 0.0, 0.0, sy, 0.0, 0.0])
    }

    #[must_use]
    pub fn skew(angle: f32) -> Self {
        Self([1.0, 0.0, angle.tan(), 1.0, 0.0, 0.0])
    }

    #[must_use]
    pub fn compose(self, rhs: Self) -> Self {
        let [a, b, c, d, e, f] = self.0;
        let [g, h, i, j, k, l] = rhs.0;
        Self([
            a * g + c * h,
            b * g + d * h,
            a * i + c * j,
            b * i + d * j,
            a * k + c * l + e,
            b * k + d * l + f,
        ])
    }

    #[must_use]
    pub fn apply(self, p: [f32; 2]) -> [f32; 2] {
        let [a, b, c, d, e, f] = self.0;
        [a * p[0] + c * p[1] + e, b * p[0] + d * p[1] + f]
    }

    #[must_use]
    pub fn det(self) -> f32 {
        self.0[0] * self.0[3] - self.0[1] * self.0[2]
    }

    #[must_use]
    pub fn inverse(self) -> Option<Self> {
        let det = self.det();
        if det.abs() < 1e-12 || !det.is_finite() {
            return None;
        }
        let [a, b, c, d, e, f] = self.0;
        let (ia, ib, ic, id) = (d / det, -b / det, -c / det, a / det);
        Some(Self([
            ia,
            ib,
            ic,
            id,
            -(ia * e + ic * f),
            -(ib * e + id * f),
        ]))
    }

    #[must_use]
    pub fn about(self, pivot: [f32; 2]) -> Self {
        Self::translate(pivot[0], pivot[1])
            .compose(self)
            .compose(Self::translate(-pivot[0], -pivot[1]))
    }

    #[must_use]
    pub fn parts(self) -> Parts {
        let [a, b, c, d, e, f] = self.0;
        let sx = a.hypot(b);
        if sx < 1e-12 {
            return Parts {
                x: e,
                y: f,
                angle: 0.0,
                sx: 0.0,
                sy: d,
                shear: 0.0,
            };
        }
        Parts {
            x: e,
            y: f,
            angle: b.atan2(a),
            sx,
            sy: self.det() / sx,
            shear: (a * c + b * d) / sx,
        }
    }

    #[must_use]
    pub fn is_identity(self, eps: f32) -> bool {
        self.0
            .iter()
            .zip(Self::IDENTITY.0.iter())
            .all(|(v, w)| (v - w).abs() <= eps)
    }

    #[must_use]
    pub fn is_finite(self) -> bool {
        self.0.iter().all(|v| v.is_finite())
    }
}
