import React from 'react';
import { TbDeviceFloppy, TbPlus, TbPrinter, TbTrash } from 'react-icons/tb';
import { btn, dark } from './common';

const ACTIONS = {
  save: { Icon: TbDeviceFloppy, style: dark },
  add: { Icon: TbPlus },
  print: { Icon: TbPrinter },
  remove: { Icon: TbTrash, style: { color: '#dc2626', borderColor: '#dc2626' } },
};

// Nama aksi tetap terbaca lewat tooltip dan pembaca layar
export default function IconAction({ action, label, ...props }) {
  const { Icon, style } = ACTIONS[action];
  return (
    <button type="button" className={`${btn} proc-icon`} style={style} aria-label={label} title={label} {...props}>
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}
