import { useRouter } from 'expo-router';
import { ReportFlow } from '@/components/ReportFlow';
import { useReportStore } from '@/store/reportStore';

export default function CitizenReportScreen() {
  const router = useRouter();
  const fetchMyReports = useReportStore((s) => s.fetchMyReports);
  return (
    <ReportFlow
      onExit={() => router.navigate('/(citizen)/tabs')}
      onFollow={(id) => {
        fetchMyReports();
        if (id) router.navigate(`/(citizen)/report/${id}`);
        else router.navigate('/(citizen)/tabs/my-reports');
      }}
    />
  );
}
