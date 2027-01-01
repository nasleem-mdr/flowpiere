import React from 'react';
import BaseField from '@/features/management/shared/components/Field';
import { PROCURE_LISTS } from '../procureForms';

export default function Field(props) {
  return <BaseField lists={PROCURE_LISTS} {...props} />;
}
