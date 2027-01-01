import React from 'react';
import BaseField from '@/features/management/shared/components/Field';
import { LISTS } from '../hseForms';

export default function Field(props) {
  return <BaseField lists={LISTS} {...props} />;
}
