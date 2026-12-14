import { useState } from 'react';
import {
  Badge,
  FilterChip,
  Person,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@crm/ui';
import { GuideSection } from './guide-section';

const people = [
  ['Example One', 'one@example.test', 'Active', 'success', 12],
  ['Example Two', 'two@example.test', 'Invited', 'info', 3],
  ['Example Three', 'three@example.test', 'Suspended', 'warning', 0],
] as const;
const tones = [
  'neutral',
  'accent',
  'info',
  'success',
  'warning',
  'error',
] as const;

export function DataExamples() {
  return (
    <GuideSection
      id="data"
      title="Lists that read the same everywhere"
      description="Tabs, tables, people and status labels. The rows below are placeholders."
    >
      <Tabs defaultValue="table">
        <TabsList aria-label="Data display examples">
          <TabsTrigger value="table">Table</TabsTrigger>
          <TabsTrigger value="badges">Status labels</TabsTrigger>
        </TabsList>
        <TabsContent value="table">
          <TableContainer label="Example people">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Person</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead align="end">Records</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {people.map(([name, email, status, tone, records]) => (
                  <TableRow key={email}>
                    <TableCell>
                      <Person name={name} detail={email} />
                    </TableCell>
                    <TableCell>
                      <Badge tone={tone}>{status}</Badge>
                    </TableCell>
                    <TableCell align="end">{records}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </TabsContent>
        <TabsContent value="badges">
          <div className="example-actions">
            {tones.map((tone) => (
              <Badge key={tone} tone={tone}>
                {tone[0]!.toUpperCase() + tone.slice(1)}
              </Badge>
            ))}
          </div>
          <FilterExample />
        </TabsContent>
      </Tabs>
    </GuideSection>
  );
}

const filters = [
  ['All', undefined],
  ['Overdue', '3'],
  ['Due today', '4'],
] as const;

function FilterExample() {
  const [chosen, choose] = useState<string>('All');
  return (
    <div className="example-actions" role="group" aria-label="Example filters">
      {filters.map(([label, count]) => (
        <FilterChip
          key={label}
          pressed={chosen === label}
          count={count}
          onClick={() => choose(label)}
        >
          {label}
        </FilterChip>
      ))}
    </div>
  );
}
