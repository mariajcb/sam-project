import PostPage, { PostPageProps } from 'components/PostPage'
import {
  type Post,
  postAndMoreStoriesQuery,
  Settings,
  settingsQuery,
} from 'lib/sanity.queries'
import { usePresentationQuery } from 'next-sanity/hooks'

export default function PreviewPostPage(props: PostPageProps) {
  const { data: postData } = usePresentationQuery<typeof postAndMoreStoriesQuery>({
    query: postAndMoreStoriesQuery,
    params: { slug: props.post.slug },
  })

  const { data: settingsData } = usePresentationQuery<typeof settingsQuery>({
    query: settingsQuery,
  })

  const postPreview = postData?.post || props.post
  const morePosts = postData?.morePosts || props.morePosts
  const settings = settingsData || props.settings

  if (!postData || !settingsData) {
    return (
      <PostPage
        preview
        loading={true}
        post={postPreview}
        morePosts={[]}
        settings={settings}
      />
    )
  }

  if (!postData.post) {
    return (
      <main className="container mx-auto px-5 py-20">
        <h1 className="text-2xl font-bold">This post is no longer available.</h1>
      </main>
    )
  }

  return (
    <PostPage
      preview
      loading={false}
      post={postPreview}
      morePosts={morePosts}
      settings={settings}
    />
  )
}
