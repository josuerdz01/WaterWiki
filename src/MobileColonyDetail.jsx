import React from 'react';
import Modal from './Modal';
export default function MobileColonyDetail({children,onClose,timeline}){return <Modal heading="Detalle de colonia" label="Detalle de la zona seleccionada" closeLabel="Cerrar detalle" onClose={onClose} bodyClassName="mobile-detail-scroll" afterHeader={timeline&&<div className="mobile-detail-timeline">{timeline}</div>}>{children}</Modal>}
