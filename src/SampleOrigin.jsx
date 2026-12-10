import React from 'react';
import {sampleOrigin} from './sampleOrigins';
export default function SampleOrigin({report}){const {label,Icon}=sampleOrigin(report);return <span className="sample-origin-label"><span className="sample-origin-caption">{report.demo?'Origen simulado:':'Origen:'}</span><strong className="sample-origin-value"><Icon size={19} strokeWidth={1.75} aria-hidden="true"/>{label}</strong></span>}
