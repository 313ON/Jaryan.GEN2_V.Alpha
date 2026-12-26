export function consequences(record, records) {
  const affected=[]
  const seen=new Set([record.id])
  const queue=[record]
  for (const source of queue) {
    for (const target of records) {
      if (seen.has(target.id) || !target.links.some(link=>link.id===source.id && link.version===source.version)) continue
      seen.add(target.id)
      affected.push(target)
      queue.push(target)
    }
  }
  return affected.sort((left,right)=>left.id<right.id?-1:1)
}
