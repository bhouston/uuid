const REGEX =
  /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/i;

/**
 * Test a value to see if it is a valid UUID
 *
 * @ensures !result || typeof uuid === 'string'
 * @ensures typeof uuid !== 'string' || !result || uuid.length === 36
 * @ensures typeof uuid !== 'string' || !result || /^.{14}[0-8f]/i.test(uuid)
 * @ensures typeof uuid !== 'string' || !result || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid)
 * @ensures typeof uuid !== 'string' || result || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uuid)
 * @ensures uuid !== '00000000-0000-0000-0000-000000000000' || result
 */
function validate(uuid: unknown) {
  return typeof uuid === 'string' && REGEX.test(uuid);
}

export default validate;
