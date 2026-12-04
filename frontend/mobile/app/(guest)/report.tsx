import { useRouter } from 'expo-router';
import { ReportFlow } from '@/components/ReportFlow';

export default function GuestReportScreen() {
  const router = useRouter();
  return (
    <ReportFlow
      guest
      onExit={() => (router.canGoBack() ? router.back() : router.replace('/(guest)'))}
      onStatus={(id) =>
        router.replace(id ? `/(guest)/status?code=${encodeURIComponent(id)}` : '/(guest)/status')
      }
    />
  );
}
