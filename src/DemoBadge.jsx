import React from 'react';
import {FlaskConical} from 'lucide-react';
export default function DemoBadge(){if(import.meta.env.VITE_REAL_DATA_ONLY==='true')return null;return <span className="demo-data-badge"><FlaskConical size={13} aria-hidden="true"/><span>Datos de prueba</span></span>}
